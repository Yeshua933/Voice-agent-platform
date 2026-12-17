// Onboarding (billing plan B10): the steps a new business goes through before real callers reach
// its agent. Each step is read from the business's own data, so the checklist can never say
// "done" for something that is not; the first time a step is seen done, it is recorded with when
// and by whom. A business with no onboarding record predates onboarding and counts as live.
import { createHmac } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import type pg from "pg";
import { withAdmin, type Db } from "./client.js";
import { onboarding, platformSettings } from "./schema.js";

export const ONBOARDING_STEPS = ["business_added", "owner_signed_in", "knowledge", "greeting_privacy", "plan", "phone_number", "test_call", "team"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export interface StepState {
  key: OnboardingStep;
  done: boolean;
  at: string | null;
  by: string | null;
}

export interface OnboardingStatus {
  tenantId: string;
  stage: "setup" | "live";
  steps: StepState[];
  done: number;
  total: number;
  workingAlone: boolean;
  createdAt: string | null;
  updatedAt: string | null;
  /** Not live and no step changed for three days or more. */
  stuck: boolean;
}

const STUCK_DAYS = 3;
const PENDING = /pendiente/i;

type Facts = {
  created_by: string | null;
  owner_signed_in: string | null;
  published_by: string | null;
  hours: string | null;
  services: unknown;
  disclosure: string | null;
  plan_status: string | null;
  plan_by: string | null;
  numbers: number;
  test_calls: number;
  members: number;
};

/** What the business's data says about each step, and who did it when that is known. */
async function facts(db: Db, tenantId: string): Promise<Facts> {
  const res = await
    db.execute<Facts>(sql`
      SELECT
        (SELECT created_by FROM onboarding WHERE subject_tenant_id = ${tenantId}) AS created_by,
        (SELECT u.email FROM "member" m JOIN "user" u ON u.id = m."userId"
          WHERE m."organizationId" = ${tenantId} AND m.role = 'owner' AND u."emailVerified" LIMIT 1) AS owner_signed_in,
        v.published_by, v.profile->>'publishedHours' AS hours, v.profile->'services' AS services, v.profile->>'greetingDisclosure' AS disclosure,
        s.status::text AS plan_status, s.updated_by AS plan_by,
        (SELECT count(*)::int FROM phone_numbers p WHERE p.tenant_id = ${tenantId} AND p.active) AS numbers,
        -- B12: a finished call to one of the business's active numbers proves the number (and any
        -- forwarding to it) reaches the agent.
        (SELECT count(*)::int FROM calls c WHERE c.tenant_id = ${tenantId} AND c.status = 'ended' AND c.context_version_id = v.id
            AND c.called_number IN (SELECT e164 FROM phone_numbers p WHERE p.tenant_id = ${tenantId} AND p.active)) AS test_calls,
        (SELECT count(*)::int FROM "member" m WHERE m."organizationId" = ${tenantId}) AS members
      FROM (SELECT 1) one
      LEFT JOIN context_versions v ON v.tenant_id = ${tenantId} AND v.status = 'published'
      LEFT JOIN subscriptions s ON s.tenant_id = ${tenantId}`);
  return res.rows[0]!;
}

function evaluate(f: Facts, workingAlone: boolean): Record<OnboardingStep, { done: boolean; by: string | null }> {
  const services = Array.isArray(f.services) ? (f.services as string[]).filter((s) => s.trim() && !PENDING.test(s)) : [];
  const knowledge = Boolean(f.published_by !== null && f.hours?.trim() && !PENDING.test(f.hours) && services.length > 0);
  return {
    business_added: { done: true, by: f.created_by },
    owner_signed_in: { done: Boolean(f.owner_signed_in), by: f.owner_signed_in },
    knowledge: { done: knowledge, by: f.published_by },
    greeting_privacy: { done: Boolean(f.published_by !== null && f.disclosure?.trim()), by: f.published_by },
    plan: { done: ["trial", "active", "comped"].includes(f.plan_status ?? ""), by: f.plan_by },
    phone_number: { done: f.numbers > 0, by: null },
    test_call: { done: f.test_calls > 0, by: null },
    team: { done: f.members > 1 || workingAlone, by: null },
  };
}

/** The business's onboarding, recording any step newly seen done. */
export async function onboardingStatus(pool: pg.Pool, tenantId: string, now = new Date()): Promise<OnboardingStatus> {
  const [row] = await withAdmin(pool, (db) => db.select().from(onboarding).where(eq(onboarding.subjectTenantId, tenantId)));
  const workingAlone = row?.workingAlone ?? false;
  const current = evaluate(await withAdmin(pool, db => facts(db, tenantId)), workingAlone);
  const recorded = (row?.steps ?? {}) as Record<string, { at: string; by: string | null }>;
  let changed = false;
  for (const key of ONBOARDING_STEPS) {
    if (current[key].done && !recorded[key]) {
      recorded[key] = { at: now.toISOString(), by: current[key].by };
      changed = true;
    }
  }
  if (row && changed) {
    await withAdmin(pool, (db) => db.update(onboarding).set({ steps: recorded, updatedAt: now }).where(eq(onboarding.subjectTenantId, tenantId)));
  }
  const steps = ONBOARDING_STEPS.map((key) => ({ key, done: current[key].done, at: current[key].done ? (recorded[key]?.at ?? null) : null, by: current[key].done ? (recorded[key]?.by ?? null) : null }));
  const stage = row ? (row.stage === "live" ? "live" : "setup") : "live";
  const updatedAt = changed ? now : (row?.updatedAt ?? null);
  return {
    tenantId,
    stage,
    steps,
    done: steps.filter((s) => s.done).length,
    total: steps.length,
    workingAlone,
    createdAt: row?.createdAt.toISOString() ?? null,
    updatedAt: updatedAt?.toISOString() ?? null,
    stuck: stage === "setup" && Boolean(updatedAt) && now.getTime() - updatedAt!.getTime() >= STUCK_DAYS * 86_400_000,
  };
}

export async function startOnboarding(pool: pg.Pool, tenantId: string, by: string): Promise<void> {
  await withAdmin(pool, (db) => db.insert(onboarding).values({ subjectTenantId: tenantId, stage: "setup", createdBy: by }).onConflictDoNothing());
}

export async function setWorkingAlone(pool: pg.Pool, tenantId: string, alone: boolean): Promise<void> {
  await withAdmin(pool, (db) => db.update(onboarding).set({ workingAlone: alone, updatedAt: new Date() }).where(eq(onboarding.subjectTenantId, tenantId)));
}

/** The checks that must pass before real callers reach the agent (the go-live checklist, B12). */
export const GO_LIVE_STEPS: readonly OnboardingStep[] = ["owner_signed_in", "knowledge", "greeting_privacy", "plan", "phone_number", "test_call", "team"];

/** Move the business to live, or refuse with the checks still missing. */
export async function goLive(pool: pg.Pool, tenantId: string, by: string, now = new Date()): Promise<{ ok: true } | { ok: false; missing: OnboardingStep[] }> {
  return withAdmin(pool, db => activateInTransaction(db, tenantId, by, now));
}

export async function activateInTransaction(db: Db, tenantId: string, by: string, now = new Date()): Promise<{ ok: true } | { ok: false; missing: OnboardingStep[] }> {
  const [row] = await db.select().from(onboarding).where(eq(onboarding.subjectTenantId, tenantId)).for("update");
  if (!row || row.stage === "live") return { ok: true };
  const checks = evaluate(await facts(db, tenantId),row.workingAlone);
  const missing = GO_LIVE_STEPS.filter(key => !checks[key].done);
  if (missing.length) return { ok: false, missing };
    const updated = await db.update(onboarding).set({ stage: "live", liveAt: now, updatedAt: now })
      .where(and(eq(onboarding.subjectTenantId, tenantId), eq(onboarding.stage, "setup"))).returning();
    if (!updated.length) throw new Error("Setup changed");
    await db.delete(platformSettings).where(eq(platformSettings.key, testKey(tenantId)));
    await db.execute(sql`INSERT INTO admin_audit (admin_email, action, subject_tenant_id) VALUES (${by}, 'went_live', ${tenantId})`);
  return { ok: true };
}

const testKey = (tenantId: string) => `onboarding-test:${tenantId}`;
const TEST_MINUTES = 10;

// Never store a raw caller ID. The portal and agent share the deployment secret.
function callerHash(tenantId: string, caller: string) {
  const secret = process.env.BETTER_AUTH_SECRET || (process.env.NODE_ENV !== "production" ? "local-test-only" : "");
  if (!secret) throw new Error("Missing test caller secret");
  return createHmac("sha256", secret).update(JSON.stringify(["test-caller", tenantId, caller])).digest("hex");
}

/** Allow one designated caller to test a setup business for ten minutes. */
export async function allowTestCaller(pool: pg.Pool, tenantId: string, caller: string, by: string) {
  if (!/^\+[1-9]\d{7,14}$/.test(caller)) throw new Error("Invalid caller number");
  const status = await onboardingStatus(pool, tenantId);
  if (status.stage !== "setup" || !readyForTest(status)) return false;
  const key = testKey(tenantId);
  const value = { hash: callerHash(tenantId, caller) };
  await withAdmin(pool, async (db) => {
    await db.insert(platformSettings).values({ key, value, updatedBy: by })
      .onConflictDoUpdate({ target: platformSettings.key, set: { value, updatedBy: by, updatedAt: sql`now()` } });
    await db.execute(sql`INSERT INTO admin_audit (admin_email, action, subject_tenant_id) VALUES (${by}, 'allowed_test_caller', ${tenantId})`);
  });
  return true;
}

export function readyForTest(status: OnboardingStatus) {
  return status.steps.every((step) => step.key === "test_call" || step.key === "team" || step.done);
}

/** Existing live businesses retain normal routing. Setup calls need a matching, unexpired caller. */
export async function onboardingAllowsCall(pool: pg.Pool, tenantId: string, caller: string | null): Promise<boolean> {
  const result = await withAdmin(pool, (db) => db.execute<{ stage: string; hash: string | null }>(sql`
    SELECT o.stage, s.value->>'hash' AS hash FROM onboarding o
    LEFT JOIN platform_settings s ON s.key = ${testKey(tenantId)}
      AND s.updated_at > now() - make_interval(mins => ${TEST_MINUTES})
    WHERE o.subject_tenant_id = ${tenantId}`));
  const row = result.rows[0];
  if (!row || row.stage === "live") return true;
  if (row.stage !== "setup" || !caller || !row.hash || row.hash !== callerHash(tenantId, caller)) return false;
  return readyForTest(await onboardingStatus(pool, tenantId));
}
