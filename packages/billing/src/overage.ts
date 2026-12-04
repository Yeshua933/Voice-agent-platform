// Extra minutes, held days and staff corrections (billing plan B6).
//
// - reportOverage: every few minutes, tell the provider's meter how many extra minutes may be
//   charged so far this period: never more than the owner's extra-minutes limit, never minutes on
//   a held day. Each report is the difference from what was already reported, with an identifier
//   so a retried report is not counted twice.
// - detectUnusualDays: a day with many times the business's usual minutes is held for staff
//   review, and the owner is told. Staff release (charge) or waive (never charge) it.
// - Credits, refunds and one-time discounts, always with a reason and a named person.

import { and, eq, sql } from "drizzle-orm";
import type pg from "pg";
import { raiseCostAlert, schema, usageSummary, withAdmin } from "@vap/db";
import { toCentavos } from "./money.js";
import type { BillingConfig, Stripe } from "./provider.js";
import { EXTRA_MINUTES_EVENT, pricesFor, providerKey } from "./sync.js";

const { billingAdjustments, subscriptions, usageHolds, usageReports } = schema;

/** A day is unusual when it has at least this many minutes and five times the usual day. */
export const UNUSUAL_MIN_MINUTES = 60;
export const UNUSUAL_FACTOR = 5;

type Paying = {
  tenant_id: string;
  customer: string;
  subscription: string;
  plan_key: string;
};

async function payingBusinesses(pool: pg.Pool): Promise<Paying[]> {
  const res = await withAdmin(pool, (db) =>
    db.execute<Paying>(sql`
      SELECT tenant_id, provider_customer_id AS customer, provider_subscription_id AS subscription, plan_key
        FROM subscriptions
       WHERE provider_subscription_id IS NOT NULL AND provider_customer_id IS NOT NULL AND status IN ('active', 'past_due')`),
  );
  return res.rows;
}

// Businesses whose extra-minutes line was already checked against their plan this period.
const aligned = new Set<string>();

export interface ReportResult {
  tenantId: string;
  period: string;
  chargeable: number;
  reportedBefore: number;
  reportedNow: number;
}

/** Report each paying business's extra minutes to the meter, up to its limit. */
export async function reportOverage(pool: pg.Pool, stripe: Stripe, config: BillingConfig): Promise<ReportResult[]> {
  const provider = providerKey(config);
  const out: ReportResult[] = [];
  for (const b of await payingBusinesses(pool)) {
    const u = await usageSummary(pool, b.tenant_id);
    if (!u) continue;
    const period = u.periodStart.slice(0, 10);

    // After a scheduled downgrade applies, move the extra-minutes line to the new plan's rate.
    const alignKey = `${b.tenant_id}:${period}:${b.plan_key}`;
    if (!aligned.has(alignKey)) {
      try {
        const { overagePriceId } = await pricesFor(pool, stripe, config, b.plan_key);
        const current = await stripe.subscriptions.retrieve(b.subscription);
        const metered = current.items.data[1];
        if (overagePriceId && metered?.price.id !== overagePriceId) {
          await stripe.subscriptions.update(b.subscription, { items: [metered ? { id: metered.id, price: overagePriceId } : { price: overagePriceId }], proration_behavior: "none" });
        }
        aligned.add(alignKey);
      } catch (error) {
        console.error(`billing: extra-minutes line for ${b.tenant_id}: ${(error as Error).message}`);
      }
    }

    const [{ total } = { total: 0 }] = (
      await withAdmin(pool, (db) =>
        db.execute<{ total: number }>(sql`SELECT coalesce(sum(minutes), 0)::int AS total FROM usage_reports WHERE subject_tenant_id = ${b.tenant_id} AND period = ${period}`),
      )
    ).rows;
    const delta = u.chargeableExtraMinutes - total;
    let reportedNow = 0;
    if (delta > 0) {
      const identifier = `${b.tenant_id}:${period}:${u.chargeableExtraMinutes}`;
      const inserted = await withAdmin(pool, (db) =>
        db
          .insert(usageReports)
          .values({ subjectTenantId: b.tenant_id, period, minutes: delta, totalAfter: u.chargeableExtraMinutes, identifier, provider })
          .onConflictDoNothing()
          .returning({ id: usageReports.id }),
      );
      if (inserted[0]) {
        try {
          await stripe.billing.meterEvents.create({ event_name: EXTRA_MINUTES_EVENT, identifier, payload: { stripe_customer_id: b.customer, value: String(delta) } });
          reportedNow = delta;
        } catch (error) {
          // Not sent: forget the row so the next run tries again with the same identifier.
          await withAdmin(pool, (db) => db.delete(usageReports).where(eq(usageReports.id, inserted[0]!.id)));
          console.error(`billing: meter report for ${b.tenant_id}: ${(error as Error).message}`);
        }
      }
    }
    // Gate G7 default: at the limit the agent keeps answering, nothing more is charged, and
    // platform owners are told once per period.
    const billableExtra = u.usedMinutes - u.heldMinutes - u.includedMinutes;
    if (u.extraLimit > 0 && billableExtra >= u.extraLimit) {
      await raiseCostAlert(pool, { kind: "extra_limit", scope: b.tenant_id, period, thresholdPct: 100, spentUsd: billableExtra, limitUsd: u.extraLimit });
    }
    out.push({ tenantId: b.tenant_id, period, chargeable: u.chargeableExtraMinutes, reportedBefore: total, reportedNow });
  }
  return out;
}

/** Hold today's and yesterday's minutes for review when they are far above the business's usual day. */
export async function detectUnusualDays(pool: pg.Pool): Promise<number> {
  let held = 0;
  for (const b of await payingBusinesses(pool)) {
    const res = await withAdmin(pool, (db) =>
      db.execute<{ day: string; minutes: number; usual: number }>(sql`
        WITH t AS (SELECT timezone AS tz FROM tenants WHERE id = ${b.tenant_id}),
        days AS (
          SELECT d::date AS day FROM t, generate_series((now() AT TIME ZONE t.tz)::date - 15, (now() AT TIME ZONE t.tz)::date, interval '1 day') d
        ),
        per_day AS (
          SELECT days.day, coalesce(sum(CASE WHEN c.status = 'ended' AND c.ended_at IS NOT NULL
                   THEN ceil(greatest(extract(epoch FROM (c.ended_at - c.started_at)), 0) / 60.0)::int ELSE 0 END), 0)::int AS minutes
            FROM days CROSS JOIN t
            LEFT JOIN calls c ON c.tenant_id = ${b.tenant_id} AND (c.started_at AT TIME ZONE t.tz)::date = days.day
           GROUP BY days.day
        )
        SELECT to_char(p.day, 'YYYY-MM-DD') AS day, p.minutes,
               (SELECT round(avg(q.minutes))::int FROM per_day q WHERE q.day < p.day AND q.day >= p.day - 14) AS usual
          FROM per_day p
         WHERE p.day >= (SELECT max(day) FROM days) - 1`),
    );
    for (const d of res.rows) {
      const usual = d.usual ?? 0;
      if (d.minutes < Math.max(UNUSUAL_MIN_MINUTES, UNUSUAL_FACTOR * usual)) continue;
      const rows = await withAdmin(pool, (db) =>
        db.insert(usageHolds).values({ subjectTenantId: b.tenant_id, day: d.day, minutes: d.minutes, usualMinutes: usual }).onConflictDoNothing().returning({ id: usageHolds.id }),
      );
      if (!rows[0]) continue;
      held++;
      // The owner sees it in the portal (a notice in this billing period); platform owners in the bell.
      const period = (await usageSummary(pool, b.tenant_id))?.periodStart.slice(0, 10) ?? d.day;
      await withAdmin(pool, (db) =>
        db.execute(sql`
          INSERT INTO usage_notices (tenant_id, period, kind, used_minutes, included_minutes, extra_limit)
          VALUES (${b.tenant_id}, ${period}::date, ${`usage_held:${d.day}`}, ${d.minutes}, ${usual}, 0)
          ON CONFLICT (tenant_id, period, kind) DO NOTHING`),
      );
      await raiseCostAlert(pool, { kind: "usage_held", scope: b.tenant_id, period: d.day, thresholdPct: 100, spentUsd: d.minutes, limitUsd: usual });
    }
  }
  return held;
}

/** Staff decision on a held day: released minutes are charged (within the limit), waived ones never. */
export async function decideHold(pool: pg.Pool, holdId: number, decision: "released" | "waived", by: string, reason: string): Promise<{ tenantId: string; day: string }> {
  const rows = await withAdmin(pool, (db) =>
    db
      .update(usageHolds)
      .set({ status: decision, decidedBy: by, decidedAt: new Date(), reason })
      .where(and(eq(usageHolds.id, holdId), eq(usageHolds.status, "held")))
      .returning({ tenantId: usageHolds.subjectTenantId, day: usageHolds.day }),
  );
  if (!rows[0]) throw new Error("That hold was already decided");
  return rows[0];
}

async function billingIds(pool: pg.Pool, tenantId: string) {
  const [sub] = await withAdmin(pool, (db) => db.select().from(subscriptions).where(eq(subscriptions.tenantId, tenantId)));
  if (!sub?.providerCustomerId) throw new Error("This business has no billing account");
  return { customer: sub.providerCustomerId, subscription: sub.providerSubscriptionId };
}

export type Adjustment =
  | { kind: "credit"; amountMxn: string }
  | { kind: "refund"; amountMxn: string; invoiceId: string }
  | { kind: "discount"; percentOff: number };

/** A staff correction, applied at the provider and recorded with its reason. */
export async function applyAdjustment(pool: pg.Pool, stripe: Stripe, tenantId: string, adj: Adjustment, reason: string, by: string): Promise<string> {
  const { customer, subscription } = await billingIds(pool, tenantId);
  let ref: string;
  if (adj.kind === "credit") {
    const centavos = toCentavos(adj.amountMxn);
    if (centavos <= 0) throw new Error("A credit must be more than zero");
    // A negative balance pays the next invoices first; the owner sees it on the next bill.
    const txn = await stripe.customers.createBalanceTransaction(customer, { amount: -centavos, currency: "mxn", description: reason });
    ref = txn.id;
  } else if (adj.kind === "refund") {
    const centavos = toCentavos(adj.amountMxn);
    if (centavos <= 0) throw new Error("A refund must be more than zero");
    const invoice = await stripe.invoices.retrieve(adj.invoiceId);
    if (invoice.customer !== customer) throw new Error("That invoice is not this business's");
    const note = await stripe.creditNotes.create({ invoice: adj.invoiceId, amount: centavos, refund_amount: centavos, memo: reason });
    ref = note.id;
  } else {
    if (!subscription) throw new Error("This business has no subscription to discount");
    if (!Number.isInteger(adj.percentOff) || adj.percentOff < 1 || adj.percentOff > 100) throw new Error("A discount is 1 to 100 percent");
    const coupon = await stripe.coupons.create({ percent_off: adj.percentOff, duration: "once", name: `${adj.percentOff}% off one month` });
    await stripe.subscriptions.update(subscription, { discounts: [{ coupon: coupon.id }] });
    ref = coupon.id;
  }
  await withAdmin(pool, (db) =>
    db.insert(billingAdjustments).values({
      subjectTenantId: tenantId,
      kind: adj.kind,
      amountMxn: adj.kind === "discount" ? null : adj.amountMxn,
      percentOff: adj.kind === "discount" ? adj.percentOff : null,
      invoiceId: adj.kind === "refund" ? adj.invoiceId : null,
      reason,
      providerRef: ref,
      createdBy: by,
    }),
  );
  return ref;
}

/** The business's credit balance at the provider, in centavos (positive = credit to use). */
export async function creditBalance(pool: pg.Pool, stripe: Stripe, tenantId: string): Promise<number> {
  const [sub] = await withAdmin(pool, (db) => db.select().from(subscriptions).where(eq(subscriptions.tenantId, tenantId)));
  if (!sub?.providerCustomerId) return 0;
  const c = await stripe.customers.retrieve(sub.providerCustomerId);
  return "deleted" in c && c.deleted ? 0 : Math.max(0, -(c.balance ?? 0));
}

export interface Reconciliation {
  period: string | null;
  usedMinutes: number;
  includedMinutes: number;
  heldMinutes: number;
  chargeable: number;
  extraLimit: number;
  reportedThisPeriod: number;
  reports: Array<{ period: string; minutes: number }>;
  billed: Array<{ invoiceId: string; created: string; extraMinutes: number; totalCentavos: number; refundedCentavos: number }>;
  holds: Array<{ id: number; day: string; minutes: number; usual: number; status: string; decidedBy: string | null; reason: string | null }>;
  adjustments: Array<{ id: number; kind: string; amountMxn: string | null; percentOff: number | null; invoiceId: string | null; reason: string; createdBy: string; createdAt: string }>;
  creditCentavos: number;
}

/** Our minutes against what was reported and billed, plus holds and corrections, for the console. */
export async function reconciliation(pool: pg.Pool, stripe: Stripe, tenantId: string): Promise<Reconciliation> {
  const u = await usageSummary(pool, tenantId);
  const period = u?.periodStart.slice(0, 10) ?? null;
  const { reports, holds, adjustments, sub } = await withAdmin(pool, async (db) => ({
    reports: (
      await db.execute<{ period: string; minutes: number }>(sql`
        SELECT to_char(period, 'YYYY-MM-DD') AS period, sum(minutes)::int AS minutes FROM usage_reports
         WHERE subject_tenant_id = ${tenantId} GROUP BY period ORDER BY period DESC LIMIT 6`)
    ).rows,
    holds: await db.select().from(usageHolds).where(eq(usageHolds.subjectTenantId, tenantId)).orderBy(sql`${usageHolds.day} DESC`).limit(20),
    adjustments: await db.select().from(billingAdjustments).where(eq(billingAdjustments.subjectTenantId, tenantId)).orderBy(sql`${billingAdjustments.createdAt} DESC`).limit(20),
    sub: (await db.select().from(subscriptions).where(eq(subscriptions.tenantId, tenantId)))[0],
  }));
  let billed: Reconciliation["billed"] = [];
  let creditCentavos = 0;
  if (sub?.providerCustomerId) {
    try {
      const list = await stripe.invoices.list({ customer: sub.providerCustomerId, limit: 12 });
      billed = list.data.map((i) => ({
        invoiceId: i.id ?? "",
        created: new Date(i.created * 1000).toISOString(),
        extraMinutes: i.lines.data.filter((l) => /extra minutes/i.test(l.description ?? "")).reduce((n, l) => n + (l.quantity ?? 0), 0),
        totalCentavos: i.total,
        refundedCentavos: Number((i as unknown as { amount_refunded?: number }).amount_refunded ?? 0),
      }));
      creditCentavos = await creditBalance(pool, stripe, tenantId);
    } catch (error) {
      console.error(`billing: reconciliation for ${tenantId}: ${(error as Error).message}`);
    }
  }
  return {
    period,
    usedMinutes: u?.usedMinutes ?? 0,
    includedMinutes: u?.includedMinutes ?? 0,
    heldMinutes: u?.heldMinutes ?? 0,
    chargeable: u?.chargeableExtraMinutes ?? 0,
    extraLimit: u?.extraLimit ?? 0,
    reportedThisPeriod: reports.find((r) => r.period === period)?.minutes ?? 0,
    reports,
    billed,
    holds: holds.map((h) => ({ id: h.id, day: h.day, minutes: h.minutes, usual: h.usualMinutes, status: h.status, decidedBy: h.decidedBy, reason: h.reason })),
    adjustments: adjustments.map((a) => ({ id: a.id, kind: a.kind, amountMxn: a.amountMxn, percentOff: a.percentOff, invoiceId: a.invoiceId, reason: a.reason, createdBy: a.createdBy, createdAt: a.createdAt.toISOString() })),
    creditCentavos,
  };
}

export interface MarginRow {
  tenantId: string;
  name: string;
  month: string;
  revenueMxn: number;
  refundsMxn: number;
  costUsd: number;
  costMxn: number;
  marginMxn: number;
}

/**
 * Revenue (paid invoices, from the provider's webhooks) against cost (our cost lines, in USD,
 * converted at an assumed rate) per business and month. The rate is an estimate the page shows.
 */
export async function margin(pool: pg.Pool, usdToMxn: number, months = 3): Promise<MarginRow[]> {
  const res = await withAdmin(pool, (db) =>
    db.execute<{ tenant_id: string; name: string; month: string; revenue: string; refunds: string; cost: string }>(sql`
      WITH months AS (
        SELECT to_char(m, 'YYYY-MM') AS month FROM generate_series(date_trunc('month', now()) - ${months - 1} * interval '1 month', date_trunc('month', now()), interval '1 month') m
      ),
      rev AS (
        SELECT subject_tenant_id AS tenant_id, to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month,
               sum((payload->'data'->'object'->>'amount_paid')::numeric) / 100 AS revenue
          FROM billing_events WHERE type = 'invoice.paid' AND subject_tenant_id IS NOT NULL GROUP BY 1, 2
      ),
      ref AS (
        SELECT subject_tenant_id AS tenant_id, to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month, sum(amount_mxn) AS refunds
          FROM billing_adjustments WHERE kind = 'refund' GROUP BY 1, 2
      ),
      cost AS (
        SELECT tenant_id, to_char(at AT TIME ZONE 'UTC', 'YYYY-MM') AS month, sum(cost_usd) AS cost FROM cost_lines GROUP BY 1, 2
      )
      SELECT t.id AS tenant_id, t.name, months.month,
             coalesce(rev.revenue, 0)::text AS revenue, coalesce(ref.refunds, 0)::text AS refunds, coalesce(cost.cost, 0)::text AS cost
        FROM tenants t CROSS JOIN months
        LEFT JOIN rev ON rev.tenant_id = t.id AND rev.month = months.month
        LEFT JOIN ref ON ref.tenant_id = t.id AND ref.month = months.month
        LEFT JOIN cost ON cost.tenant_id = t.id AND cost.month = months.month
       ORDER BY months.month DESC, t.name`),
  );
  return res.rows.map((r) => {
    const revenueMxn = Number(r.revenue);
    const refundsMxn = Number(r.refunds);
    const costUsd = Number(r.cost);
    const costMxn = Math.round(costUsd * usdToMxn * 100) / 100;
    return { tenantId: r.tenant_id, name: r.name, month: r.month, revenueMxn, refundsMxn, costUsd, costMxn, marginMxn: Math.round((revenueMxn - refundsMxn - costMxn) * 100) / 100 };
  });
}
