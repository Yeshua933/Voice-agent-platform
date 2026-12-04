// Console reads and writes for the cost guard (billing plan B0). Platform tables, so vap_admin.
import { desc, eq, isNull, sql } from "drizzle-orm";
import { businessSpend, costGuardSettings, platformSpend, schema, withAdmin, type CostGuardSettings } from "@vap/db";
import { pool } from "./db";

const { costAlerts, guardEvents, platformSettings } = schema;

/** The limits only the owner can set at each provider; the console records who confirmed them. */
export const PROVIDER_CHECKS = ["openai_budget", "twilio_balance_alert", "twilio_autorecharge", "stripe_test_only"] as const;
export type ProviderCheck = (typeof PROVIDER_CHECKS)[number];

export async function costGuardView() {
  const [settings, spend, businesses] = await Promise.all([costGuardSettings(pool), platformSpend(pool), businessSpend(pool)]);
  return withAdmin(pool, async (db) => {
    const alerts = await db.select().from(costAlerts).orderBy(desc(costAlerts.id)).limit(50);
    const events = await db
      .select({ id: guardEvents.id, kind: guardEvents.kind, tenantId: guardEvents.subjectTenantId, openaiCallId: guardEvents.openaiCallId, detail: guardEvents.detail, at: guardEvents.at })
      .from(guardEvents)
      .orderBy(desc(guardEvents.id))
      .limit(50);
    const [checks] = await db.select({ value: platformSettings.value }).from(platformSettings).where(eq(platformSettings.key, "provider_checks"));
    return {
      settings,
      spend,
      businesses: businesses.slice(0, 10),
      alerts: alerts.map((a) => ({ ...a, createdAt: a.createdAt.toISOString(), acknowledgedAt: a.acknowledgedAt?.toISOString() ?? null })),
      events: events.map((e) => ({ ...e, detail: e.detail as Record<string, string | number | null>, at: e.at.toISOString() })),
      providerChecks: (checks?.value ?? {}) as Record<string, { by: string; at: string }>,
    };
  });
}

export async function saveSettings(value: CostGuardSettings, by: string) {
  await withAdmin(pool, (db) =>
    db.insert(platformSettings).values({ key: "cost_guard", value, updatedBy: by }).onConflictDoUpdate({ target: platformSettings.key, set: { value, updatedBy: by, updatedAt: new Date() } }),
  );
}

export async function setProviderCheck(key: ProviderCheck, confirmed: boolean, by: string) {
  await withAdmin(pool, async (db) => {
    await db.execute(sql`INSERT INTO platform_settings (key, value, updated_by) VALUES ('provider_checks', '{}'::jsonb, ${by}) ON CONFLICT (key) DO NOTHING`);
    await db.execute(sql`
      UPDATE platform_settings SET updated_by = ${by}, updated_at = now(),
        value = ${confirmed ? sql`value || jsonb_build_object(${key}::text, jsonb_build_object('by', ${by}::text, 'at', now()))` : sql`value - ${key}::text`}
       WHERE key = 'provider_checks'`);
  });
}

export async function acknowledge(id: number, by: string) {
  await withAdmin(pool, (db) => db.update(costAlerts).set({ acknowledgedBy: by, acknowledgedAt: new Date() }).where(eq(costAlerts.id, id)));
}

/** Unacknowledged alerts for the notifications bell. */
export async function openAlerts() {
  return withAdmin(pool, async (db) => {
    const rows = await db.select().from(costAlerts).where(isNull(costAlerts.acknowledgedAt)).orderBy(desc(costAlerts.id)).limit(10);
    return rows.map((a) => ({ id: a.id, kind: a.kind, scope: a.scope, period: a.period, thresholdPct: a.thresholdPct, spentUsd: a.spentUsd, limitUsd: a.limitUsd, createdAt: a.createdAt.toISOString() }));
  });
}
