// Changing, cancelling and reviewing a business's plan (billing plan B5). The no-surprise rules:
// every change is quoted first (exact amount today and from next month, tax included), and the
// change is refused if the amount would differ from the quote the owner confirmed. Upgrades start
// now and charge the difference for the rest of the month; downgrades wait for the end of the
// paid month; a trial is never charged. State still changes only through the provider's webhooks.

import { eq } from "drizzle-orm";
import type pg from "pg";
import { schema, withAdmin } from "@vap/db";
import { toCentavos } from "./money.js";
import type { BillingConfig, Stripe } from "./provider.js";
import { startCheckout } from "./checkout.js";
import { notForSale, priceFor, pricesFor } from "./sync.js";

const { plans, subscriptions } = schema;

export type ChangeKind = "checkout" | "confirm_trial" | "trial_switch" | "upgrade" | "downgrade" | "keep" | "same";

export interface PlanQuote {
  kind: ChangeKind;
  planKey: string;
  planName: string;
  /** Charged today, in centavos (MXN × 100), tax included. */
  todayCentavos: number;
  /** The monthly price from the next bill on, in centavos. */
  monthlyCentavos: number;
  /** When the new plan starts (ISO). */
  effectiveAt: string;
  /** When the monthly price is first charged (ISO). */
  monthlyFrom: string;
  /** Trial days a first subscription gets (checkout only). */
  trialDays: number;
  /** Passed back on confirm so the provider prorates to the same second as the quote. */
  prorationDate: number;
}

async function load(pool: pg.Pool, tenantId: string, planKey: string) {
  return withAdmin(pool, async (db) => {
    const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.tenantId, tenantId));
    const [plan] = await db.select().from(plans).where(eq(plans.key, planKey));
    return { sub, plan };
  });
}

const hasLiveSubscription = (sub: typeof subscriptions.$inferSelect) => Boolean(sub.providerSubscriptionId) && sub.status !== "canceled";

export async function quotePlanChange(pool: pg.Pool, stripe: Stripe, config: BillingConfig, tenantId: string, planKey: string, prorationDate = Math.floor(Date.now() / 1000)): Promise<PlanQuote> {
  const { sub, plan } = await load(pool, tenantId, planKey);
  if (!sub) throw new Error("This business has no subscription");
  if (!plan) throw new Error("That plan does not exist");
  const base = { planKey: plan.key, planName: plan.name, monthlyCentavos: toCentavos(plan.priceMxn), trialDays: 0, prorationDate };
  const now = new Date(prorationDate * 1000).toISOString();
  const periodEnd = (sub.currentPeriodEnd ?? new Date(prorationDate * 1000)).toISOString();

  // B7: a free trial has no card. Choosing a plan during it (even the same one) confirms it:
  // the card is taken now and the first charge waits for the trial's end date.
  if (sub.status === "trial" && sub.providerSubscriptionId) {
    const current = await stripe.subscriptions.retrieve(sub.providerSubscriptionId);
    if (current.metadata?.confirmed !== "yes") {
      const reason = notForSale(plan);
      if (reason) throw new Error(`${plan.name} is not for sale: ${reason}`);
      return { ...base, kind: "confirm_trial", todayCentavos: 0, effectiveAt: now, monthlyFrom: (sub.trialEndsAt ?? sub.currentPeriodEnd ?? new Date()).toISOString() };
    }
  }

  if (plan.key === sub.planKey && hasLiveSubscription(sub)) {
    if (sub.scheduledPlanKey && toCentavos(plan.priceMxn) !== toCentavos(sub.priceMxn)) throw new Error("This plan's price has changed since you subscribed; contact support to keep it");
    // Choosing the current plan again cancels a scheduled downgrade; nothing is charged.
    return { ...base, kind: sub.scheduledPlanKey ? "keep" : "same", monthlyCentavos: toCentavos(sub.priceMxn), todayCentavos: 0, effectiveAt: now, monthlyFrom: periodEnd };
  }
  const reason = notForSale(plan);
  if (reason) throw new Error(`${plan.name} is not for sale: ${reason}`);

  if (!hasLiveSubscription(sub)) {
    const trialDays = sub.providerSubscriptionId ? 0 : plan.trialDays;
    return { ...base, kind: "checkout", todayCentavos: trialDays > 0 ? 0 : base.monthlyCentavos, trialDays, effectiveAt: now, monthlyFrom: new Date((prorationDate + trialDays * 86_400) * 1000).toISOString() };
  }
  if (sub.status === "trial") return { ...base, kind: "trial_switch", todayCentavos: 0, effectiveAt: now, monthlyFrom: (sub.trialEndsAt ?? sub.currentPeriodEnd ?? new Date()).toISOString() };

  const newCentavos = base.monthlyCentavos;
  if (newCentavos > toCentavos(sub.priceMxn)) {
    const price = await priceFor(pool, stripe, config, plan.key);
    const current = await stripe.subscriptions.retrieve(sub.providerSubscriptionId!);
    const preview = await stripe.invoices.createPreview({
      customer: sub.providerCustomerId!,
      subscription: sub.providerSubscriptionId!,
      subscription_details: { items: [{ id: current.items.data[0]!.id, price }], proration_behavior: "always_invoice", proration_date: prorationDate },
    });
    return { ...base, kind: "upgrade", todayCentavos: preview.amount_due, effectiveAt: now, monthlyFrom: periodEnd };
  }
  return { ...base, kind: "downgrade", todayCentavos: 0, effectiveAt: periodEnd, monthlyFrom: periodEnd };
}

export interface ConfirmInput {
  tenantId: string;
  planKey: string;
  /** What the owner saw and confirmed. */
  expectedTodayCentavos: number;
  expectedMonthlyCentavos: number;
  prorationDate: number;
  email: string;
  successUrl: string;
  cancelUrl: string;
}

/** Carry out a quoted change. Returns a URL when the owner must finish on the provider's page. */
export async function confirmPlanChange(pool: pg.Pool, stripe: Stripe, config: BillingConfig, input: ConfirmInput): Promise<{ kind: ChangeKind; redirectUrl: string | null }> {
  // A quote older than 10 minutes is stale: prices or the period may have moved.
  if (Math.abs(Date.now() / 1000 - input.prorationDate) > 600) throw new Error("This quote has expired. Review the amount again.");
  const quote = await quotePlanChange(pool, stripe, config, input.tenantId, input.planKey, input.prorationDate);
  if (quote.todayCentavos !== input.expectedTodayCentavos || quote.monthlyCentavos !== input.expectedMonthlyCentavos) {
    throw new Error("The amount changed since you reviewed it. Nothing was charged; review it again.");
  }
  const { sub } = await load(pool, input.tenantId, input.planKey);
  if (!sub) throw new Error("This business has no subscription");

  if (quote.kind === "same") return { kind: quote.kind, redirectUrl: null };
  if (quote.kind === "confirm_trial") {
    const { url } = await startCheckout(pool, stripe, config, {
      tenantId: input.tenantId,
      planKey: input.planKey,
      email: input.email,
      successUrl: input.successUrl,
      cancelUrl: input.cancelUrl,
      trialEnd: sub.trialEndsAt ?? undefined,
    });
    return { kind: quote.kind, redirectUrl: url };
  }
  if (quote.kind === "checkout") {
    const { url } = await startCheckout(pool, stripe, config, { tenantId: input.tenantId, planKey: input.planKey, email: input.email, successUrl: input.successUrl, cancelUrl: input.cancelUrl });
    return { kind: quote.kind, redirectUrl: url };
  }

  const current = await stripe.subscriptions.retrieve(sub.providerSubscriptionId!);
  const itemId = current.items.data[0]!.id;
  const { priceId: price, overagePriceId } = await pricesFor(pool, stripe, config, input.planKey);
  // The extra-minutes line follows the plan (B6); added when the subscription did not have one.
  const meteredItem = current.items.data[1];
  const items = [{ id: itemId, price }, ...(overagePriceId ? [meteredItem ? { id: meteredItem.id, price: overagePriceId } : { price: overagePriceId }] : [])];
  if (quote.kind === "upgrade") {
    await stripe.subscriptions.update(sub.providerSubscriptionId!, {
      items,
      proration_behavior: "always_invoice",
      proration_date: input.prorationDate,
      metadata: { plan_key: input.planKey, scheduled_plan_key: "", scheduled_at: "" },
    });
  } else if (quote.kind === "trial_switch" || quote.kind === "keep") {
    await stripe.subscriptions.update(sub.providerSubscriptionId!, {
      items,
      proration_behavior: "none",
      metadata: { plan_key: input.planKey, scheduled_plan_key: "", scheduled_at: "" },
    });
  } else {
    // Downgrade: the provider charges the new price from the next bill; the plan (and its
    // features) stays until the paid month ends.
    const at = Math.floor((sub.currentPeriodEnd ?? new Date()).getTime() / 1000);
    await stripe.subscriptions.update(sub.providerSubscriptionId!, {
      // Only the monthly price changes now; this month's extra minutes keep this month's rate.
      // The extra-minutes line is moved to the new plan once the change applies (reportOverage).
      items: [{ id: itemId, price }],
      proration_behavior: "none",
      metadata: { scheduled_plan_key: input.planKey, scheduled_at: String(at) },
    });
  }
  return { kind: quote.kind, redirectUrl: null };
}

/** Cancel at the end of the paid month (no fee), or undo that before it happens. */
export async function setCancelAtPeriodEnd(pool: pg.Pool, stripe: Stripe, tenantId: string, cancel: boolean): Promise<void> {
  const [sub] = await withAdmin(pool, (db) => db.select().from(subscriptions).where(eq(subscriptions.tenantId, tenantId)));
  if (!sub || !hasLiveSubscription(sub)) throw new Error("There is no paid subscription to cancel");
  await stripe.subscriptions.update(sub.providerSubscriptionId!, { cancel_at_period_end: cancel });
}

export interface InvoiceRow {
  id: string;
  created: string;
  description: string;
  totalCentavos: number;
  status: string;
  url: string | null;
}

export async function listInvoices(pool: pg.Pool, stripe: Stripe, tenantId: string): Promise<InvoiceRow[]> {
  const [sub] = await withAdmin(pool, (db) => db.select().from(subscriptions).where(eq(subscriptions.tenantId, tenantId)));
  if (!sub?.providerCustomerId) return [];
  const list = await stripe.invoices.list({ customer: sub.providerCustomerId, limit: 12 });
  return list.data.map((i) => ({
    id: i.id ?? "",
    created: new Date(i.created * 1000).toISOString(),
    description: i.description ?? "Plan",
    totalCentavos: i.total,
    status: i.status ?? "open",
    url: i.hosted_invoice_url ?? null,
  }));
}
