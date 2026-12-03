// Business context versions: append-only history, one draft at a time, one published.
// Publishing makes a version live for the agent's next call; calls in progress keep the
// version they started with (calls.context_version_id). Plan: transcript-portal.md
// "Business context editor (improvement loop)".
import { and, desc, eq, inArray, max, sql } from "drizzle-orm";
import { buildInstructions, type BusinessProfile } from "@vap/context";
import { schema, withTenant } from "@vap/db";
import { pool } from "./db";

const { calls, contextVersions, unansweredQuestions } = schema;

export async function listVersions(tenantId: string) {
  return withTenant(pool, tenantId, (db) =>
    db
      .select({
        id: contextVersions.id,
        version: contextVersions.version,
        status: contextVersions.status,
        profile: contextVersions.profile,
        instructions: contextVersions.instructions,
        note: contextVersions.note,
        resolvesGaps: contextVersions.resolvesGaps,
        enabledTools: contextVersions.enabledTools,
        createdBy: contextVersions.createdBy,
        createdAt: contextVersions.createdAt,
        publishedBy: contextVersions.publishedBy,
        publishedAt: contextVersions.publishedAt,
      })
      .from(contextVersions)
      .orderBy(desc(contextVersions.version)),
  );
}

/** Save the form as the business's draft: updates the open draft, or starts a new version. */
export async function saveDraft(
  tenantId: string,
  profile: BusinessProfile,
  by: string,
  note: string | null,
  resolvesGaps: string[] = [],
  enabledTools?: string[],
) {
  const instructions = buildInstructions(profile);
  return withTenant(pool, tenantId, async (db) => {
    const [draft] = await db.select({ id: contextVersions.id }).from(contextVersions).where(eq(contextVersions.status, "draft")).limit(1);
    if (draft) {
      await db
        .update(contextVersions)
        .set({ profile, instructions, note, resolvesGaps, ...(enabledTools ? { enabledTools } : {}), createdBy: by, createdAt: sql`now()` })
        .where(eq(contextVersions.id, draft.id));
      return draft.id;
    }
    // A new version starts with the tools of the live one unless the editor says otherwise.
    const [live] = await db.select({ enabledTools: contextVersions.enabledTools }).from(contextVersions).where(eq(contextVersions.status, "published")).limit(1);
    const tools = enabledTools ?? ((live?.enabledTools as string[] | undefined) ?? []);
    const [{ next }] = await db.select({ next: sql<number>`coalesce(${max(contextVersions.version)}, 0) + 1` }).from(contextVersions);
    const [row] = await db
      .insert(contextVersions)
      .values({ tenantId, version: next!, status: "draft", profile, instructions, note, resolvesGaps, enabledTools: tools, createdBy: by })
      .returning({ id: contextVersions.id });
    return row!.id;
  });
}

/** Make the draft live: the published version becomes archived, the draft published. */
export async function publishDraft(tenantId: string, by: string) {
  return withTenant(pool, tenantId, async (db) => {
    const [draft] = await db.select().from(contextVersions).where(eq(contextVersions.status, "draft")).limit(1);
    if (!draft) throw new Error("There is no draft to publish");
    await db.update(contextVersions).set({ status: "archived" }).where(eq(contextVersions.status, "published"));
    await db
      .update(contextVersions)
      .set({ status: "published", publishedBy: by, publishedAt: sql`now()` })
      .where(and(eq(contextVersions.id, draft.id), eq(contextVersions.status, "draft")));
    // Gaps this version answers are now resolved by it (the improvement loop).
    const gapIds = (draft.resolvesGaps as string[]).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
    if (gapIds.length) {
      await db
        .update(unansweredQuestions)
        .set({ status: "resolved", resolvedByVersionId: draft.id })
        .where(and(inArray(unansweredQuestions.id, gapIds), eq(unansweredQuestions.status, "open")));
    }
    return draft.version;
  });
}

/** Start a draft from an older version. History is never rewritten: publishing it adds a new version. */
export async function restoreAsDraft(tenantId: string, versionId: string, by: string) {
  const [old] = await withTenant(pool, tenantId, (db) =>
    db.select({ profile: contextVersions.profile, version: contextVersions.version }).from(contextVersions).where(eq(contextVersions.id, versionId)),
  );
  if (!old) throw new Error("Version not found");
  return saveDraft(tenantId, old.profile as BusinessProfile, by, `Restored from v${old.version}`);
}

export async function discardDraft(tenantId: string) {
  await withTenant(pool, tenantId, (db) => db.delete(contextVersions).where(eq(contextVersions.status, "draft")));
}

/** Normalise a question so the same question asked twice groups together. */
function groupKey(q: string) {
  return q
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Open questions the agent could not answer, grouped and counted, newest call first in each group. */
export async function listGaps(tenantId: string) {
  const rows = await withTenant(pool, tenantId, (db) =>
    db
      .select({
        id: unansweredQuestions.id,
        question: unansweredQuestions.question,
        callId: unansweredQuestions.callId,
        startedAt: calls.startedAt,
        callerMasked: calls.callerMasked,
      })
      .from(unansweredQuestions)
      .leftJoin(calls, eq(calls.id, unansweredQuestions.callId))
      .where(eq(unansweredQuestions.status, "open"))
      .orderBy(desc(calls.startedAt)),
  );
  const groups = new Map<string, { question: string; ids: string[]; calls: Array<{ id: string; startedAt: string; callerMasked: string | null }> }>();
  for (const r of rows) {
    const key = groupKey(r.question);
    const g = groups.get(key) ?? { question: r.question, ids: [], calls: [] };
    g.ids.push(r.id);
    if (r.callId && r.startedAt) g.calls.push({ id: r.callId, startedAt: r.startedAt.toISOString(), callerMasked: r.callerMasked });
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.ids.length - a.ids.length);
}
