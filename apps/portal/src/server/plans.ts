// Plans and each business's plan (billing plan B1). Platform tables, so vap_admin.
import { asc, eq, sql } from "drizzle-orm";
import { schema, withAdmin } from "@vap/db";
import { pool } from "./db";

const { planFeatures, plans, subscriptions } = schema;

export async function listPlans() {
  return withAdmin(pool, async (db) => {
    const rows = await db.select().from(plans).orderBy(asc(plans.sort), asc(plans.key));
    const feats = await db.select().from(planFeatures);
    const counts = await db.execute<{ plan_key: string; n: number }>(sql`SELECT plan_key, count(*)::int AS n FROM subscriptions GROUP BY plan_key`);
    return rows.map((p) => ({
      ...p,
      createdAt: p.createdAt.toISOString(),
      features: Object.fromEntries(feats.filter((f) => f.planKey === p.key).map((f) => [f.featureKey, f.enabled])) as Record<string, boolean>,
      businesses: counts.rows.find((c) => c.plan_key === p.key)?.n ?? 0,
    }));
  });
}

export interface PlanInput {
  key: string;
  name: string;
  description: string;
  priceMxn: string;
  includedMinutes: number;
  overageMxnPerMinute: string;
  defaultExtraMinutesLimit: number;
  maxNumbers: number;
  maxSeats: number;
  trialDays: number;
  trialMinutes: number;
  active: boolean;
  public: boolean;
  placeholder: boolean;
  sort: number;
  /** Feature key → on/off; keys left out fall back to the catalog default. */
  features: Record<string, boolean>;
}

/**
 * Create or update a plan. Existing businesses keep the price they subscribed at: their
 * subscription holds its own copy, so a price change here only applies to new subscriptions.
 */
export async function savePlan(input: PlanInput) {
  const { features, key, ...rest } = input;
  await withAdmin(pool, async (db) => {
    await db.insert(plans).values({ key, ...rest }).onConflictDoUpdate({ target: plans.key, set: rest });
    await db.delete(planFeatures).where(eq(planFeatures.planKey, key));
    const rows = Object.entries(features).map(([featureKey, enabled]) => ({ planKey: key, featureKey, enabled }));
    if (rows.length) await db.insert(planFeatures).values(rows);
  });
}

export async function subscriptionFor(tenantId: string) {
  return withAdmin(pool, async (db) => {
    const [s] = await db.select().from(subscriptions).where(eq(subscriptions.tenantId, tenantId));
    if (!s) return null;
    const [p] = await db.select({ name: plans.name, placeholder: plans.placeholder }).from(plans).where(eq(plans.key, s.planKey));
    return {
      ...s,
      planName: p?.name ?? s.planKey,
      placeholder: p?.placeholder ?? false,
      trialEndsAt: s.trialEndsAt?.toISOString() ?? null,
      currentPeriodStart: s.currentPeriodStart?.toISOString() ?? null,
      currentPeriodEnd: s.currentPeriodEnd?.toISOString() ?? null,
      pastDueSince: s.pastDueSince?.toISOString() ?? null,
      priceChangeAt: s.priceChangeAt?.toISOString() ?? null,
      scheduledAt: s.scheduledAt?.toISOString() ?? null,
      providerEventAt: s.providerEventAt?.toISOString() ?? null,
      updatedAt: s.updatedAt.toISOString(),
      createdAt: s.createdAt.toISOString(),
    };
  });
}

/**
 * Staff put a business on a plan at no charge ("comped"): pilots, partners, deals. The plan's
 * features apply at once. Paid plans start only through checkout with the owner's confirmation (B5).
 */
export async function compPlan(tenantId: string, planKey: string, by: string) {
  await withAdmin(pool, async (db) => {
    const [p] = await db.select().from(plans).where(eq(plans.key, planKey));
    if (!p) throw new Error("Unknown plan");
    const values = { planKey, status: "comped" as const, priceMxn: "0", overageMxnPerMinute: "0", includedMinutes: p.includedMinutes, extraMinutesLimit: 0, updatedBy: by, updatedAt: new Date() };
    await db.insert(subscriptions).values({ tenantId, ...values }).onConflictDoUpdate({ target: subscriptions.tenantId, set: values });
  });
}
