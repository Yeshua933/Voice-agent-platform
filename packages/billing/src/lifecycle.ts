// Subscription lifecycle (billing plan B7): what happens around payments and time.
//
// - A failed payment starts a grace period (GRACE_DAYS). When it ends unpaid, the business is
//   suspended with a "billing:" reason: calls are refused, the portal stays readable so the owner
//   can pay. Paying lifts a billing suspension at once; a staff suspension is never lifted here.
// - After SUSPENDED_CANCEL_DAYS unpaid, the subscription is canceled at the provider.
// - A trial without a confirmed plan ends without a charge; reminders go 7 days and 1 day before.
// - A plan's new price reaches existing businesses only after 30 days' notice.
// Every change is written to the audit log as "system:billing".

import { and, eq, sql } from "drizzle-orm";
import type pg from "pg";
import { schema, withAdmin, type Db } from "@vap/db";
import { emailOwners, portalUrl } from "@vap/mail";
import { toCentavos } from "./money.js";
import type { BillingConfig, Stripe } from "./provider.js";
import { pricesFor } from "./sync.js";

const { plans, subscriptions, tenants } = schema;

export const GRACE_DAYS = 7;
export const SUSPENDED_CANCEL_DAYS = 30;
export const PRICE_NOTICE_DAYS = 30;
const DAY = 86_400_000;

export const BILLING_REASON = "billing:";
export const isBillingReason = (reason: string | null | undefined) => Boolean(reason?.startsWith(BILLING_REASON));

export async function auditSystem(db: Db, action: string, tenantId: string | null): Promise<void> {
  await db.execute(sql`INSERT INTO admin_audit (admin_email, action, subject_tenant_id) VALUES ('system:billing', ${action}, ${tenantId})`);
}

/** Suspend for a billing reason, unless the business is already suspended (by staff or billing). */
export async function billingSuspend(db: Db, tenantId: string, why: string): Promise<boolean> {
  const rows = await db
    .update(tenants)
    .set({ suspendedAt: new Date(), suspendedReason: `${BILLING_REASON} ${why}` })
    .where(and(eq(tenants.id, tenantId), sql`${tenants.suspendedAt} IS NULL`))
    .returning({ id: tenants.id });
  if (rows[0]) await auditSystem(db, `suspended (${why})`, tenantId);
  return Boolean(rows[0]);
}

/** Lift a billing suspension. A suspension staff made stays. */
export async function billingUnsuspend(db: Db, tenantId: string): Promise<boolean> {
  const rows = await db
    .update(tenants)
    .set({ suspendedAt: null, suspendedReason: null })
    .where(and(eq(tenants.id, tenantId), sql`${tenants.suspendedReason} LIKE ${BILLING_REASON + "%"}`))
    .returning({ id: tenants.id });
  if (rows[0]) await auditSystem(db, "reactivated (paid)", tenantId);
  return Boolean(rows[0]);
}

export async function tenantSuspension(db: Db, tenantId: string): Promise<{ suspended: boolean; reason: string | null }> {
  const [t] = await db.select({ at: tenants.suspendedAt, reason: tenants.suspendedReason }).from(tenants).where(eq(tenants.id, tenantId));
  return { suspended: Boolean(t?.at), reason: t?.reason ?? null };
}

const longDate = (d: Date, locale: string) => d.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export interface TickResult {
  trialReminders: number;
  suspended: string[];
  canceled: string[];
  pricesApplied: string[];
}

/** The time-based part of the lifecycle. Run by the worker every few minutes; safe to repeat. */
export async function lifecycleTick(pool: pg.Pool, stripe: Stripe, config: BillingConfig, now = new Date()): Promise<TickResult> {
  const result: TickResult = { trialReminders: 0, suspended: [], canceled: [], pricesApplied: [] };
  const subs = await withAdmin(pool, (db) => db.select().from(subscriptions));

  for (const s of subs) {
    // Trial reminders: 7 days and 1 day before the end, once each.
    if (s.status === "trial" && s.trialEndsAt && s.trialEndsAt > now) {
      const daysLeft = Math.ceil((s.trialEndsAt.getTime() - now.getTime()) / DAY);
      for (const mark of [7, 1]) {
        if (daysLeft <= mark) {
          result.trialReminders += await emailOwners(
            pool,
            s.tenantId,
            "trial_ending",
            { days: daysLeft, date: longDate(s.trialEndsAt, "es-MX"), url: portalUrl("/settings/billing") },
            `trial_ending:${s.providerSubscriptionId}:${mark}`,
          );
        }
      }
    }

    // Grace period over: suspend for billing.
    if (s.status === "past_due" && s.pastDueSince && now.getTime() - s.pastDueSince.getTime() >= GRACE_DAYS * DAY) {
      const done = await withAdmin(pool, async (db) => {
        await db.update(subscriptions).set({ status: "suspended", updatedAt: now, updatedBy: "system:billing" }).where(and(eq(subscriptions.tenantId, s.tenantId), eq(subscriptions.status, "past_due")));
        return billingSuspend(db, s.tenantId, "payment overdue");
      });
      if (done) {
        result.suspended.push(s.tenantId);
        await emailOwners(pool, s.tenantId, "suspended", { url: portalUrl("/settings/billing") }, `suspended:${s.tenantId}:${s.pastDueSince.toISOString()}`);
      }
    }

    // Unpaid for too long while suspended: cancel at the provider (its webhook records it).
    if (s.status === "suspended" && s.pastDueSince && s.providerSubscriptionId && now.getTime() - s.pastDueSince.getTime() >= (GRACE_DAYS + SUSPENDED_CANCEL_DAYS) * DAY) {
      const { reason } = await withAdmin(pool, (db) => tenantSuspension(db, s.tenantId));
      if (isBillingReason(reason)) {
        try {
          await stripe.subscriptions.cancel(s.providerSubscriptionId);
          await withAdmin(pool, (db) => auditSystem(db, `canceled (unpaid ${GRACE_DAYS + SUSPENDED_CANCEL_DAYS} days)`, s.tenantId));
          result.canceled.push(s.tenantId);
        } catch (error) {
          console.error(`billing: cancel ${s.tenantId}: ${(error as Error).message}`);
        }
      }
    }

    // An announced price change is due: move the subscription to the plan's current price.
    if (s.pendingPriceMxn && s.priceChangeAt && s.priceChangeAt <= now) {
      try {
        if (s.providerSubscriptionId && ["trial", "active", "past_due"].includes(s.status)) {
          const { priceId } = await pricesFor(pool, stripe, config, s.planKey);
          const current = await stripe.subscriptions.retrieve(s.providerSubscriptionId);
          await stripe.subscriptions.update(s.providerSubscriptionId, { items: [{ id: current.items.data[0]!.id, price: priceId }], proration_behavior: "none" });
        }
        await withAdmin(pool, async (db) => {
          await db
            .update(subscriptions)
            .set({ priceMxn: s.pendingPriceMxn!, pendingPriceMxn: null, priceChangeAt: null, updatedAt: now, updatedBy: "system:billing" })
            .where(eq(subscriptions.tenantId, s.tenantId));
          await auditSystem(db, `price_change_applied: ${s.priceMxn} → ${s.pendingPriceMxn} MXN`, s.tenantId);
        });
        result.pricesApplied.push(s.tenantId);
      } catch (error) {
        console.error(`billing: price change for ${s.tenantId}: ${(error as Error).message}`);
      }
    }
  }
  return result;
}

const pesos = (mxn: string) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", currencyDisplay: "code" }).format(Number(mxn)).replace(/ /g, " ");

/**
 * A plan's price changed (console): tell each business that pays a different price, and apply
 * the new price to it only after 30 days. Businesses on a free pilot are not affected.
 */
export async function announcePriceChange(pool: pg.Pool, planKey: string, now = new Date()): Promise<number> {
  const at = new Date(now.getTime() + PRICE_NOTICE_DAYS * DAY);
  const { plan, affected } = await withAdmin(pool, async (db) => {
    const [plan] = await db.select().from(plans).where(eq(plans.key, planKey));
    if (!plan) return { plan: null, affected: [] };
    const subs = await db.select().from(subscriptions).where(and(eq(subscriptions.planKey, planKey), sql`${subscriptions.status} IN ('trial', 'active', 'past_due')`));
    const affected = subs.filter((s) => toCentavos(s.priceMxn) !== toCentavos(plan.priceMxn) && (!s.pendingPriceMxn || toCentavos(s.pendingPriceMxn) !== toCentavos(plan.priceMxn)));
    for (const s of affected) {
      await db.update(subscriptions).set({ pendingPriceMxn: plan.priceMxn, priceChangeAt: at, updatedAt: now, updatedBy: "system:billing" }).where(eq(subscriptions.tenantId, s.tenantId));
      await auditSystem(db, `price_change_notice: ${s.priceMxn} → ${plan.priceMxn} MXN from ${at.toISOString().slice(0, 10)}`, s.tenantId);
    }
    return { plan, affected };
  });
  if (!plan) return 0;
  for (const s of affected) {
    await emailOwners(
      pool,
      s.tenantId,
      "price_change",
      { plan: plan.name, oldAmount: pesos(s.priceMxn), newAmount: pesos(plan.priceMxn), date: longDate(at, "es-MX"), url: portalUrl("/settings/billing") },
      `price_change:${s.tenantId}:${plan.priceMxn}`,
    );
  }
  return affected.length;
}
