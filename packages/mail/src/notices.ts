// Emails for what the worker already raises (billing plan B8): each business's usage notices go
// to its owners, and cost alerts go to platform owners (and, for the extra-minutes limit, to the
// business's owners too). Run every few minutes; the dedupe keys make it safe to repeat.

import { sql } from "drizzle-orm";
import type pg from "pg";
import { isEnabled, knowledgeWeeks, withAdmin } from "@vap/db";
import { emailOwners, emailPlatformOwners, portalUrl } from "./send.js";

const NOTICE_TEMPLATES: Record<string, string> = { included_80: "usage_80", included_100: "usage_100", extra_80: "extra_80" };

function alertDetail(kind: string, a: { spent: number; limit: number; period: string; pct: number; name: string | null }): string {
  switch (kind) {
    case "platform_day":
      return `${a.pct}% of the daily budget: $${a.spent.toFixed(2)} of $${a.limit.toFixed(2)} on ${a.period}`;
    case "platform_month":
      return `${a.pct}% of the monthly budget: $${a.spent.toFixed(2)} of $${a.limit.toFixed(2)} in ${a.period}`;
    case "business_month":
      return `${a.name ?? "A business"} passed $${a.limit.toFixed(2)} of cost this month ($${a.spent.toFixed(2)})`;
    case "extra_limit":
      return `${a.name ?? "A business"} reached its limit of ${a.limit} extra minutes`;
    case "usage_held":
      return `${a.name ?? "A business"} had ${a.spent} minutes on ${a.period} (usual day ${a.limit}); held for review`;
    default:
      return kind;
  }
}

/** Email the notices and alerts of the last two days that have not been emailed yet. Returns how many emails were new. */
export async function emailPendingNotices(pool: pg.Pool): Promise<number> {
  let sent = 0;
  const notices = await withAdmin(pool, (db) =>
    db.execute<{ id: number; tenant_id: string; kind: string; used_minutes: number; included_minutes: number; extra_limit: number }>(sql`
      SELECT id, tenant_id, kind, used_minutes, included_minutes, extra_limit FROM usage_notices WHERE created_at > now() - interval '2 days'`),
  );
  for (const n of notices.rows) {
    const held = n.kind.match(/^usage_held:(.+)$/);
    const template = held ? "usage_held" : NOTICE_TEMPLATES[n.kind];
    if (!template) continue;
    sent += await emailOwners(
      pool,
      n.tenant_id,
      template,
      { used: n.used_minutes, included: n.included_minutes, limit: n.extra_limit, date: held?.[1], url: portalUrl(held || n.kind !== "included_80" ? "/settings/billing" : "/usage") },
      `usage_notice:${n.id}`,
    );
  }

  const alerts = await withAdmin(pool, (db) =>
    db.execute<{ id: number; kind: string; scope: string; period: string; threshold_pct: number; spent_usd: string; limit_usd: string; name: string | null }>(sql`
      SELECT a.id, a.kind, a.scope, a.period, a.threshold_pct, a.spent_usd::text, a.limit_usd::text, t.name
        FROM cost_alerts a LEFT JOIN tenants t ON t.id = a.scope
       WHERE a.created_at > now() - interval '2 days'`),
  );
  for (const a of alerts.rows) {
    const detail = alertDetail(a.kind, { spent: Number(a.spent_usd), limit: Number(a.limit_usd), period: a.period, pct: a.threshold_pct, name: a.name });
    sent += await emailPlatformOwners(pool, "cost_alert", { detail, url: portalUrl("/console/cost-guard") }, `cost_alert:${a.id}`);
    // Gate G7: the business's owners are told too when they reach their extra-minutes limit.
    if (a.kind === "extra_limit") sent += await emailOwners(pool, a.scope, "extra_limit", { limit: Number(a.limit_usd), url: portalUrl("/settings/billing") }, `cost_alert:${a.id}`);
  }
  return sent;
}

/** Delete outbox rows older than 30 days (they can hold sign-in links and addresses). */
export async function purgeOutbox(pool: pg.Pool): Promise<number> {
  const res = await withAdmin(pool, (db) => db.execute(sql`DELETE FROM email_outbox WHERE created_at < now() - interval '30 days'`));
  return res.rowCount ?? 0;
}

/** The ISO week a date falls in, e.g. "2026-W50": one weekly summary per business per week. */
export function isoWeek(d = new Date()): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const start = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}-W${String(Math.ceil(((t.getTime() - start.getTime()) / 86400000 + 1) / 7)).padStart(2, "0")}`;
}

/**
 * Weekly summary of caller questions that need an answer (Knowledge plan K4), to each business's
 * owners, once per week. Only businesses that learn from calls and have not turned the summary off.
 */
export async function emailKnowledgeWeeks(pool: pg.Pool): Promise<number> {
  const week = isoWeek();
  let sent = 0;
  for (const w of await knowledgeWeeks(pool)) {
    if (!(await isEnabled(pool, w.tenantId, "knowledge_gaps")) || !(await isEnabled(pool, w.tenantId, "knowledge_weekly"))) continue;
    sent += await emailOwners(pool, w.tenantId, "knowledge_weekly", { used: w.open, days: w.newThisWeek, items: w.top, url: portalUrl("/context/questions") }, `knowledge_weekly:${w.tenantId}:${week}`);
  }
  return sent;
}

