// Cost guard (billing plan B0): the platform's own spend, from the cost lines the agent records.
// Shared by the agent (refuse or end calls), the worker (raise alerts) and the portal (console).
import { sql } from "drizzle-orm";
import type pg from "pg";
import { withAdmin } from "./client.js";

export interface CostGuardSettings {
  dailyBudgetUsd: number;
  monthlyBudgetUsd: number;
  /** At 100% of the daily or monthly budget, refuse new calls (gate G8 default: false, alerts only). */
  stopNewCallsAtBudget: boolean;
  /** The agent says goodbye and hangs up after this many minutes. */
  maxCallMinutes: number;
  /** More than this many calls from one number inside the window are refused. */
  repeatCallerLimit: number;
  repeatCallerWindowMinutes: number;
  /** A business whose cost this month passes this amount raises an alert. */
  businessMonthlyAlertUsd: number;
}

export const DEFAULT_COST_GUARD: CostGuardSettings = {
  dailyBudgetUsd: 5,
  monthlyBudgetUsd: 50,
  stopNewCallsAtBudget: false,
  maxCallMinutes: 15,
  repeatCallerLimit: 5,
  repeatCallerWindowMinutes: 10,
  businessMonthlyAlertUsd: 20,
};

export async function costGuardSettings(pool: pg.Pool): Promise<CostGuardSettings> {
  const res = await withAdmin(pool, (db) => db.execute<{ value: Partial<CostGuardSettings> }>(sql`SELECT value FROM platform_settings WHERE key = 'cost_guard'`));
  return { ...DEFAULT_COST_GUARD, ...(res.rows[0]?.value ?? {}) };
}

/** Days and months are UTC, so the platform has one budget day whatever each business's time zone. */
export function periods(now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  return { day, month: day.slice(0, 7) };
}

/** What the platform has spent today and this month (UTC), across every business. */
export async function platformSpend(pool: pg.Pool, now = new Date()): Promise<{ dayUsd: number; monthUsd: number }> {
  const { day, month } = periods(now);
  const res = await withAdmin(pool, (db) =>
    db.execute<{ day_usd: string; month_usd: string }>(sql`
      SELECT coalesce(sum(cost_usd) FILTER (WHERE (at AT TIME ZONE 'UTC')::date = ${day}::date), 0)::text AS day_usd,
             coalesce(sum(cost_usd), 0)::text AS month_usd
        FROM cost_lines WHERE at >= (${month + "-01"}::date AT TIME ZONE 'UTC')`),
  );
  return { dayUsd: Number(res.rows[0]!.day_usd), monthUsd: Number(res.rows[0]!.month_usd) };
}

/** Each business's spend this month (UTC), highest first. */
export async function businessSpend(pool: pg.Pool, now = new Date()): Promise<Array<{ tenantId: string; name: string; monthUsd: number }>> {
  const { month } = periods(now);
  const res = await withAdmin(pool, (db) =>
    db.execute<{ tenant_id: string; name: string; month_usd: string }>(sql`
      SELECT t.id AS tenant_id, t.name, coalesce(sum(c.cost_usd), 0)::text AS month_usd
        FROM tenants t LEFT JOIN cost_lines c ON c.tenant_id = t.id AND c.at >= (${month + "-01"}::date AT TIME ZONE 'UTC')
       GROUP BY t.id, t.name ORDER BY sum(c.cost_usd) DESC NULLS LAST`),
  );
  return res.rows.map((r) => ({ tenantId: r.tenant_id, name: r.name, monthUsd: Number(r.month_usd) }));
}

/** Raise an alert once per kind, scope, period and threshold. Returns true if it is new. */
export async function raiseCostAlert(pool: pg.Pool, a: { kind: string; scope: string; period: string; thresholdPct: number; spentUsd: number; limitUsd: number }): Promise<boolean> {
  const res = await withAdmin(pool, (db) =>
    db.execute(sql`
      INSERT INTO cost_alerts (kind, scope, period, threshold_pct, spent_usd, limit_usd)
      VALUES (${a.kind}, ${a.scope}, ${a.period}, ${a.thresholdPct}, ${a.spentUsd.toFixed(6)}, ${a.limitUsd.toFixed(6)})
      ON CONFLICT (kind, scope, period, threshold_pct) DO NOTHING`),
  );
  return (res.rowCount ?? 0) > 0;
}

export async function recordGuardEvent(pool: pg.Pool, e: { kind: string; tenantId?: string | null; openaiCallId?: string | null; detail?: Record<string, unknown> }) {
  await withAdmin(pool, (db) =>
    db.execute(sql`INSERT INTO guard_events (kind, subject_tenant_id, openai_call_id, detail) VALUES (${e.kind}, ${e.tenantId ?? null}, ${e.openaiCallId ?? null}, ${JSON.stringify(e.detail ?? {})}::jsonb)`),
  );
}

/**
 * Check the platform budget and each business's monthly cost; raise any alert not raised yet.
 * Thresholds: 50%, 80% and 100% of the daily and monthly budget; 100% of the per-business amount.
 */
export async function checkBudgets(pool: pg.Pool, now = new Date()): Promise<number> {
  const settings = await costGuardSettings(pool);
  const { day, month } = periods(now);
  const spend = await platformSpend(pool, now);
  let raised = 0;
  for (const pct of [50, 80, 100]) {
    if (settings.dailyBudgetUsd > 0 && spend.dayUsd >= (settings.dailyBudgetUsd * pct) / 100)
      raised += Number(await raiseCostAlert(pool, { kind: "platform_day", scope: "platform", period: day, thresholdPct: pct, spentUsd: spend.dayUsd, limitUsd: settings.dailyBudgetUsd }));
    if (settings.monthlyBudgetUsd > 0 && spend.monthUsd >= (settings.monthlyBudgetUsd * pct) / 100)
      raised += Number(await raiseCostAlert(pool, { kind: "platform_month", scope: "platform", period: month, thresholdPct: pct, spentUsd: spend.monthUsd, limitUsd: settings.monthlyBudgetUsd }));
  }
  if (settings.businessMonthlyAlertUsd > 0) {
    for (const b of await businessSpend(pool, now)) {
      if (b.monthUsd >= settings.businessMonthlyAlertUsd)
        raised += Number(await raiseCostAlert(pool, { kind: "business_month", scope: b.tenantId, period: month, thresholdPct: 100, spentUsd: b.monthUsd, limitUsd: settings.businessMonthlyAlertUsd }));
    }
  }
  return raised;
}

/** Is the platform over budget today or this month? Used by the agent when the stop is on. */
export async function overBudget(pool: pg.Pool, settings: CostGuardSettings, now = new Date()): Promise<boolean> {
  const spend = await platformSpend(pool, now);
  return (settings.dailyBudgetUsd > 0 && spend.dayUsd >= settings.dailyBudgetUsd) || (settings.monthlyBudgetUsd > 0 && spend.monthUsd >= settings.monthlyBudgetUsd);
}
