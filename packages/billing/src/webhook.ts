// The provider's signed webhooks (billing plan B3). A business's subscription state changes only
// here (or by staff in the console). Every event is kept in billing_events; an event already
// processed is never applied twice, and an event older than the last one applied is ignored.

import { eq, or, sql } from "drizzle-orm";
import type pg from "pg";
import { schema, withAdmin, type Db } from "@vap/db";
import { emailOwners, portalUrl } from "@vap/mail";
import type { Stripe } from "./provider.js";

const { billingEvents, plans, subscriptions } = schema;

type SubscriptionStatus = (typeof schema.subscriptionStatus.enumValues)[number];
type Obj = Record<string, unknown>;

export interface WebhookResult {
  /** HTTP status to answer the provider with: 400 for a bad signature, 500 so it retries. */
  status: number;
  outcome: string;
  eventId?: string;
}

/** Stripe's subscription status → ours. */
export function mapStatus(stripeStatus: string): SubscriptionStatus {
  switch (stripeStatus) {
    case "trialing":
      return "trial";
    case "active":
      return "active";
    case "past_due":
    case "unpaid":
      return "past_due";
    case "canceled":
    case "incomplete_expired":
      return "canceled";
    default:
      return "onboarding";
  }
}

const toDate = (seconds: unknown) => (typeof seconds === "number" && seconds > 0 ? new Date(seconds * 1000) : null);
const str = (v: unknown) => (typeof v === "string" && v ? v : null);

/** Newer API versions keep the period on the subscription item; older ones on the subscription. */
function periodOf(sub: Obj): { start: Date | null; end: Date | null } {
  const item = ((sub.items as Obj | undefined)?.data as Obj[] | undefined)?.[0] ?? {};
  return { start: toDate(item.current_period_start ?? sub.current_period_start), end: toDate(item.current_period_end ?? sub.current_period_end) };
}

function invoiceSubscriptionId(inv: Obj): string | null {
  const parent = (inv.parent as Obj | undefined)?.subscription_details as Obj | undefined;
  return str(parent?.subscription) ?? str(inv.subscription);
}

async function findSubscription(db: Db, refs: { tenantId?: string | null; subscriptionId?: string | null; customerId?: string | null }) {
  const conds = [];
  if (refs.tenantId) conds.push(eq(subscriptions.tenantId, refs.tenantId));
  if (refs.subscriptionId) conds.push(eq(subscriptions.providerSubscriptionId, refs.subscriptionId));
  if (refs.customerId) conds.push(eq(subscriptions.providerCustomerId, refs.customerId));
  if (conds.length === 0) return null;
  const rows = await db.select().from(subscriptions).where(or(...conds)).for("update");
  // Prefer the tenant named in metadata, then the subscription, then the customer.
  return rows.find((r) => r.tenantId === refs.tenantId) ?? rows.find((r) => r.providerSubscriptionId === refs.subscriptionId) ?? rows[0] ?? null;
}

/** Apply one verified event. Returns the business it touched and what happened. */
async function applyEvent(db: Db, event: Stripe.Event): Promise<{ tenantId: string | null; outcome: string }> {
  const object = event.data.object as unknown as Obj;
  const at = new Date(event.created * 1000);
  const by = `stripe:${event.id}`;

  if (event.type === "checkout.session.completed") {
    const meta = (object.metadata as Obj | undefined) ?? {};
    const sub = await findSubscription(db, { tenantId: str(meta.tenant_id) ?? str(object.client_reference_id), customerId: str(object.customer) });
    if (!sub) return { tenantId: null, outcome: "ignored: no business for this checkout" };
    await db
      .update(subscriptions)
      .set({ provider: "stripe", providerCustomerId: str(object.customer) ?? sub.providerCustomerId, providerSubscriptionId: str(object.subscription) ?? sub.providerSubscriptionId, updatedAt: new Date(), updatedBy: by })
      .where(eq(subscriptions.tenantId, sub.tenantId));
    return { tenantId: sub.tenantId, outcome: "applied: linked the billing account" };
  }

  if (event.type.startsWith("customer.subscription.")) {
    const meta = (object.metadata as Obj | undefined) ?? {};
    const sub = await findSubscription(db, { tenantId: str(meta.tenant_id), subscriptionId: str(object.id), customerId: str(object.customer) });
    if (!sub) return { tenantId: null, outcome: "ignored: no business for this subscription" };
    if (sub.providerEventAt && at < sub.providerEventAt) return { tenantId: sub.tenantId, outcome: "ignored: older than the last event applied" };
    if (sub.providerSubscriptionId && sub.providerSubscriptionId !== object.id && event.type !== "customer.subscription.created") {
      return { tenantId: sub.tenantId, outcome: "ignored: not this business's current subscription" };
    }

    let status = event.type === "customer.subscription.deleted" ? "canceled" : mapStatus(String(object.status));
    // A suspension is a staff decision; only a cancellation from the provider replaces it.
    if (sub.status === "suspended" && status !== "canceled") status = "suspended";
    const period = periodOf(object);
    const changes: Partial<typeof subscriptions.$inferInsert> = {
      status,
      provider: "stripe",
      providerSubscriptionId: str(object.id),
      providerCustomerId: str(object.customer) ?? sub.providerCustomerId,
      cancelAtPeriodEnd: object.cancel_at_period_end === true,
      trialEndsAt: toDate(object.trial_end),
      currentPeriodStart: period.start,
      currentPeriodEnd: period.end,
      providerEventAt: at,
      updatedAt: new Date(),
      updatedBy: by,
    };

    // The price is copied from the plan when the business subscribes, and the included minutes
    // follow trial or paid. A later edit to the plan never changes what this business pays.
    // A downgrade (B5) is carried in metadata and takes effect only once the paid month is over.
    const scheduledKey = str(meta.scheduled_plan_key);
    const scheduledAt = Number(meta.scheduled_at ?? 0);
    const scheduledDue = Boolean(scheduledKey && scheduledAt && period.start && period.start.getTime() >= scheduledAt * 1000);
    const planKey = (scheduledDue ? scheduledKey : str(meta.plan_key)) ?? sub.planKey;
    changes.scheduledPlanKey = scheduledKey && !scheduledDue ? scheduledKey : null;
    changes.scheduledAt = scheduledKey && !scheduledDue ? new Date(scheduledAt * 1000) : null;
    const [plan] = await db.select().from(plans).where(eq(plans.key, planKey));
    const subscribing = event.type === "customer.subscription.created" || sub.planKey !== planKey;
    if (plan && subscribing) {
      Object.assign(changes, { planKey, priceMxn: plan.priceMxn, overageMxnPerMinute: plan.overageMxnPerMinute });
    }
    if (plan && status === "trial" && (subscribing || sub.status !== "trial")) {
      // No-surprise rule: a trial never charges extra minutes.
      Object.assign(changes, { includedMinutes: plan.trialMinutes, extraMinutesLimit: 0 });
    } else if (plan && status === "active" && (subscribing || sub.status === "trial" || sub.status === "onboarding" || sub.status === "comped")) {
      Object.assign(changes, { includedMinutes: plan.includedMinutes, extraMinutesLimit: plan.defaultExtraMinutesLimit });
    }

    await db.update(subscriptions).set(changes).where(eq(subscriptions.tenantId, sub.tenantId));
    return { tenantId: sub.tenantId, outcome: `applied: ${sub.status} → ${status}` };
  }

  if (event.type === "invoice.payment_failed" || event.type === "invoice.paid") {
    const sub = await findSubscription(db, { subscriptionId: invoiceSubscriptionId(object), customerId: str(object.customer) });
    if (!sub) return { tenantId: null, outcome: "ignored: no business for this invoice" };
    if (sub.providerEventAt && at < sub.providerEventAt) return { tenantId: sub.tenantId, outcome: "ignored: older than the last event applied" };
    let next = sub.status;
    if (event.type === "invoice.payment_failed" && (sub.status === "active" || sub.status === "trial")) next = "past_due";
    if (event.type === "invoice.paid" && sub.status === "past_due") next = "active";
    if (next === sub.status) return { tenantId: sub.tenantId, outcome: `applied: no change (${sub.status})` };
    await db.update(subscriptions).set({ status: next, providerEventAt: at, updatedAt: new Date(), updatedBy: by }).where(eq(subscriptions.tenantId, sub.tenantId));
    return { tenantId: sub.tenantId, outcome: `applied: ${sub.status} → ${next}` };
  }

  return { tenantId: null, outcome: "ignored: not used" };
}

const pesos = (centavos: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", currencyDisplay: "code" }).format(centavos / 100).replace(/\u00a0/g, " ");

/** The owner emails an applied event deserves: a receipt for a payment, a warning for a failed one. */
async function emailForEvent(pool: pg.Pool, event: Stripe.Event, tenantId: string): Promise<void> {
  const o = event.data.object as unknown as Obj;
  if (event.type === "invoice.paid" && Number(o.amount_paid ?? 0) > 0) {
    await emailOwners(pool, tenantId, "receipt", { amount: pesos(Number(o.amount_paid)), url: str(o.hosted_invoice_url) ?? portalUrl("/settings/billing") }, `stripe:${event.id}`);
  }
  if (event.type === "invoice.payment_failed") {
    await emailOwners(pool, tenantId, "payment_failed", { amount: pesos(Number(o.amount_due ?? 0)), url: portalUrl("/settings/billing") }, `stripe:${event.id}`);
  }
}

/**
 * Verify, record and apply one webhook delivery. The raw body must be the exact bytes received,
 * because the signature covers them.
 */
export async function handleWebhook(pool: pg.Pool, stripe: Stripe, rawBody: string, signature: string | null, secret: string): Promise<WebhookResult> {
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature ?? "", secret);
  } catch {
    return { status: 400, outcome: "rejected: bad signature" };
  }
  const provider = event.livemode ? "stripe" : "stripe_test";
  try {
    const result = await withAdmin(pool, async (db) => {
      await db
        .insert(billingEvents)
        .values({ id: event.id, provider, type: event.type, createdAt: new Date(event.created * 1000), payload: event as unknown as Obj })
        .onConflictDoNothing();
      // Lock the event so two deliveries of it at once are applied by one of them only.
      const [row] = await db.select().from(billingEvents).where(eq(billingEvents.id, event.id)).for("update");
      if (row?.processedAt) return { status: 200, outcome: `duplicate: ${row.outcome ?? "already processed"}`, eventId: event.id, tenantId: null };
      const applied = await applyEvent(db, event);
      await db
        .update(billingEvents)
        .set({ processedAt: sql`now()`, outcome: applied.outcome, subjectTenantId: applied.tenantId })
        .where(eq(billingEvents.id, event.id));
      return { status: 200, outcome: applied.outcome, eventId: event.id, tenantId: applied.tenantId };
    });
    // B8: after the change is saved, tell the owners. A failed email never fails the webhook.
    if (result.tenantId) await emailForEvent(pool, event, result.tenantId).catch((e: Error) => console.error(`billing email for ${event.id}: ${e.message}`));
    return { status: result.status, outcome: result.outcome, eventId: result.eventId };
  } catch (error) {
    const message = `error: ${(error as Error).message}`.slice(0, 500);
    // Keep the failed delivery (unprocessed) so staff can see it; the provider retries it.
    await withAdmin(pool, (db) =>
      db
        .insert(billingEvents)
        .values({ id: event.id, provider, type: event.type, createdAt: new Date(event.created * 1000), payload: event as unknown as Obj, outcome: message })
        .onConflictDoUpdate({ target: billingEvents.id, set: { outcome: message } }),
    ).catch(() => undefined);
    return { status: 500, outcome: message, eventId: event.id };
  }
}
