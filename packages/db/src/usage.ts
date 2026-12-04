// Usage in minutes (billing plan B2): what a business has used this billing period. Only calls that
// ended normally count, each rounded up to the started minute (as Twilio bills); failed and
// abandoned calls never count, so a business is never charged for a call that did not happen.
import { sql } from "drizzle-orm";
import type pg from "pg";
import { withAdmin } from "./client.js";

/** Billable minutes of one call, as SQL over the calls table (alias c). */
export const BILLABLE_MINUTES = sql.raw(`CASE WHEN c.status = 'ended' AND c.ended_at IS NOT NULL
  THEN ceil(greatest(extract(epoch FROM (c.ended_at - c.started_at)), 0) / 60.0)::int ELSE 0 END`);

export interface UsageSummary {
  tenantId: string;
  /** Billing period: the subscription's, or the calendar month in the business's time zone. */
  periodStart: string;
  periodEnd: string;
  usedMinutes: number;
  includedMinutes: number;
  /** Minutes over the included ones, and the part of them that can be charged (up to the limit). */
  extraMinutes: number;
  /** Minutes on days held for review (or waived) by staff: not charged (B6). */
  heldMinutes: number;
  heldDays: string[];
  chargeableExtraMinutes: number;
  extraLimit: number;
  calls: number;
  days: Array<{ day: string; calls: number; minutes: number }>;
}

export async function usageSummary(pool: pg.Pool, tenantId: string): Promise<UsageSummary | null> {
  return withAdmin(pool, async (db) => {
    const sub = await db.execute<{ included: number; extra_limit: number; start: string; end_: string; tz: string }>(sql`
      SELECT s.included_minutes AS included, s.extra_minutes_limit AS extra_limit, t.timezone AS tz,
             coalesce(s.current_period_start, date_trunc('month', now() AT TIME ZONE t.timezone) AT TIME ZONE t.timezone)::text AS start,
             coalesce(s.current_period_end, (date_trunc('month', now() AT TIME ZONE t.timezone) + interval '1 month') AT TIME ZONE t.timezone)::text AS end_
        FROM subscriptions s JOIN tenants t ON t.id = s.tenant_id WHERE s.tenant_id = ${tenantId}`);
    const s = sub.rows[0];
    if (!s) return null;
    const days = await db.execute<{ day: string; calls: number; minutes: number }>(sql`
      SELECT to_char((c.started_at AT TIME ZONE ${s.tz})::date, 'YYYY-MM-DD') AS day, count(*)::int AS calls, sum(${BILLABLE_MINUTES})::int AS minutes
        FROM calls c
       WHERE c.tenant_id = ${tenantId} AND c.started_at >= ${s.start}::timestamptz AND c.started_at < ${s.end_}::timestamptz
       GROUP BY 1 ORDER BY 1`);
    const holds = await db.execute<{ day: string }>(sql`
      SELECT to_char(day, 'YYYY-MM-DD') AS day FROM usage_holds
       WHERE subject_tenant_id = ${tenantId} AND status IN ('held', 'waived')`);
    const heldDays = holds.rows.map((h) => h.day).filter((d) => days.rows.some((r) => r.day === d));
    const held = days.rows.filter((d) => heldDays.includes(d.day)).reduce((n, d) => n + d.minutes, 0);
    const used = days.rows.reduce((n, d) => n + d.minutes, 0);
    const extra = Math.max(0, used - s.included);
    return {
      tenantId,
      periodStart: new Date(s.start).toISOString(),
      periodEnd: new Date(s.end_).toISOString(),
      usedMinutes: used,
      includedMinutes: s.included,
      extraMinutes: extra,
      heldMinutes: held,
      heldDays,
      // Held minutes come off the top: they are the unusual ones, never charged until released.
      chargeableExtraMinutes: Math.min(Math.max(0, used - held - s.included), s.extra_limit),
      extraLimit: s.extra_limit,
      calls: days.rows.reduce((n, d) => n + d.calls, 0),
      days: days.rows,
    };
  });
}

/** The notices a usage level deserves: 80% and 100% of included minutes, 80% of the extra-minutes limit. */
export function noticesFor(u: Pick<UsageSummary, "usedMinutes" | "includedMinutes" | "extraMinutes" | "extraLimit">): string[] {
  const kinds: string[] = [];
  if (u.includedMinutes > 0 && u.usedMinutes >= u.includedMinutes * 0.8) kinds.push("included_80");
  if (u.includedMinutes > 0 && u.usedMinutes >= u.includedMinutes) kinds.push("included_100");
  if (u.extraLimit > 0 && u.extraMinutes >= u.extraLimit * 0.8) kinds.push("extra_80");
  return kinds;
}

/** Raise each business's usage notices that are due and not raised yet this period. Returns how many are new. */
export async function checkUsageNotices(pool: pg.Pool): Promise<number> {
  const tenants = await withAdmin(pool, (db) => db.execute<{ tenant_id: string }>(sql`SELECT tenant_id FROM subscriptions`));
  let raised = 0;
  for (const { tenant_id } of tenants.rows) {
    const u = await usageSummary(pool, tenant_id);
    if (!u) continue;
    for (const kind of noticesFor(u)) {
      const res = await withAdmin(pool, (db) =>
        db.execute(sql`
          INSERT INTO usage_notices (tenant_id, period, kind, used_minutes, included_minutes, extra_limit)
          VALUES (${tenant_id}, ${u.periodStart.slice(0, 10)}, ${kind}, ${u.usedMinutes}, ${u.includedMinutes}, ${u.extraLimit})
          ON CONFLICT (tenant_id, period, kind) DO NOTHING`),
      );
      raised += res.rowCount ?? 0;
    }
  }
  return raised;
}
