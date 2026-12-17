import { activateInTransaction, schema, withAdmin, type Db } from "@vap/db";
import { and, eq, sql } from "drizzle-orm";
import { isDeepStrictEqual } from "node:util";
import { createBusiness } from "./admin";
import { publishDraft, saveDraft } from "./context";
import { pool } from "./db";

const { partnerRequests: requests, adminAudit, contextVersions } = schema;
type Change =
  | { kind: "create"; input: Parameters<typeof createBusiness>[0] }
  | { kind: "publish"; profile: Parameters<typeof saveDraft>[1]; note: string | null; gaps: string[] }
  | { kind: "activate" };

async function snapshot(db: Db, business: string, kind: Change["kind"]) {
  if (kind === "create") return { stage: "Absent" };
  const result = await db.execute(sql`SELECT id FROM tenants WHERE id=${business} FOR UPDATE`);
  if (!result.rowCount) throw new Error("Business not found");
  const versions = await db
    .select({
      id: contextVersions.id,
      version: contextVersions.version,
      profile: contextVersions.profile,
      status: contextVersions.status,
      tools: contextVersions.enabledTools,
      gaps: contextVersions.resolvesGaps,
      note: contextVersions.note,
    })
    .from(contextVersions)
    .where(and(eq(contextVersions.tenantId, business), sql`status IN ('draft','published')`))
    .orderBy(contextVersions.version)
    .for("update");
  if (kind === "publish") return { versions };
  const state = await db.execute(sql`SELECT stage, working_alone FROM onboarding WHERE subject_tenant_id=${business} FOR UPDATE`);
  if (state.rows[0]?.stage !== "setup") throw new Error("Business is no longer in setup");
  const numbers = await db.execute(sql`SELECT e164 FROM phone_numbers WHERE tenant_id=${business} AND active ORDER BY e164 FOR UPDATE`);
  return { ...state.rows[0], numbers: numbers.rows, version: versions.find((v) => v.status === "published")?.id ?? null };
}

export async function submit(requester: string, business: string, change: Change) {
  return withAdmin(pool, async (db) => {
    const role = await db.execute(sql`SELECT email FROM platform_staff WHERE email=${requester} AND role='partner' FOR SHARE`);
    if (!role.rowCount) throw new Error("Partner access required");
    // Lock in the same order as review before superseding the previous request.
    await db.execute(
      sql`SELECT id FROM partner_requests WHERE business=${business} AND requester=${requester} AND kind=${change.kind} AND status='pending' FOR UPDATE`,
    );
    const baseline = await snapshot(db, business, change.kind);
    // A new submission gets a new id. An open reviewer tab can never approve a replacement.
    await db
      .update(requests)
      .set({ status: "superseded", decidedAt: new Date() })
      .where(and(eq(requests.business, business), eq(requests.requester, requester), eq(requests.kind, change.kind), eq(requests.status, "pending")));
    const [row] = await db.insert(requests).values({ business, requester, kind: change.kind, baseline, proposal: change }).returning();
    await db
      .insert(adminAudit)
      .values({
        adminEmail: requester,
        action: `request_${change.kind}:${row!.id}`,
        subjectTenantId: change.kind === "create" ? null : business,
        beforeValue: { business, status: "unsubmitted" },
        afterValue: { business, status: "pending" },
      });
  });
}

export async function myDraft(requester: string, business: string) {
  const [row] = await withAdmin(pool, (db) =>
    db
      .select()
      .from(requests)
      .where(and(eq(requests.business, business), eq(requests.requester, requester), eq(requests.kind, "publish"), eq(requests.status, "pending"))),
  );
  const change = row?.proposal as Change | undefined;
  if (row && change?.kind === "publish") return { ...change, id: row.id, at: row.requestedAt };
}

export async function queue(email: string, review: boolean) {
  const rows = await withAdmin(pool, (db) =>
    db
      .select()
      .from(requests)
      .where(review ? undefined : eq(requests.requester, email))
      .orderBy(sql`status='pending' DESC, requested_at DESC`),
  );
  return rows.map((r) => ({
    ...r,
    requestedAt: r.requestedAt.toISOString(),
    decidedAt: r.decidedAt?.toISOString() ?? null,
    baseline: JSON.stringify(r.baseline),
    proposal: JSON.stringify(r.proposal),
  }));
}

export async function decide(id: string, reviewer: string, approve: boolean) {
  return withAdmin(pool, async (db) => {
    // Take staff locks before request locks, matching role revocation.
    const [target] = await db.select({ requester: requests.requester }).from(requests).where(eq(requests.id, id));
    if (!target) throw new Error("Request not found");
    const actors = await db.execute(sql`SELECT email,role FROM platform_staff WHERE email IN (${reviewer},${target.requester}) ORDER BY email FOR SHARE`);
    const [row] = await db.select().from(requests).where(eq(requests.id, id)).for("update");
    if (!row || row.status !== "pending") throw new Error("Request already handled or replaced. Refresh the queue.");
    const { business, requester } = row;
    if (requester.toLowerCase() === reviewer.toLowerCase()) throw new Error("A different owner must decide");

    if (!actors.rows.some((a) => a.email === reviewer && a.role === "platform_owner")) throw new Error("Owner required");
    const change = row.proposal as Change;
    let before: unknown = { status: "pending" },
      after: unknown = { status: "rejected" };
    if (approve) {
      if (!actors.rows.some((a) => a.email === requester && a.role === "partner")) throw new Error("Requester no longer has partner access");
      const current = await snapshot(db, business, change.kind);
      if (!isDeepStrictEqual(current, row.baseline)) throw new Error("The business changed. Reject this request and ask for a fresh submission.");
      if (change.kind === "create") {
        await createBusiness(change.input, reviewer, undefined, db);
        before = { business, stage: "absent" };
        after = { business, stage: "setup", plan: change.input.planKey };
      } else if (change.kind === "activate") {
        const result = await activateInTransaction(db, business, reviewer);
        if (!result.ok) throw new Error("Incomplete checklist: " + result.missing.join(", "));
        before = { stage: "setup" };
        after = { stage: "live" };
      } else {
        // Reuse the normal publish checks under tenant RLS, in this same transaction.
        await db.execute(sql`SET LOCAL ROLE vap_app`);
        await db.execute(sql`SELECT set_config('app.tenant_id',${business},true)`);
        const [live] = await db.select().from(contextVersions).where(eq(contextVersions.status, "published"));
        await saveDraft(business, change.profile, requester, change.note, change.gaps, undefined, db);
        const version = await publishDraft(business, reviewer, db);
        await db.execute(sql`SET LOCAL ROLE vap_admin`);
        before = { version: live?.version ?? null, profile: live?.profile ?? null };
        after = { version, profile: change.profile };
      }
    }
    const status = approve ? "approved" : "rejected";
    await db.update(requests).set({ status, reviewer, decidedAt: new Date() }).where(eq(requests.id, id));
    await db
      .insert(adminAudit)
      .values({
        adminEmail: reviewer,
        action: `${status}_${row.kind}:${id}`,
        subjectTenantId: !approve && change.kind === "create" ? null : business,
        beforeValue: before,
        afterValue: after,
      });
    return { created: approve && change.kind === "create" ? business : null };
  });
}
