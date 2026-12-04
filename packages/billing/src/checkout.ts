// Starting a subscription (billing plan B3): the business picks a plan and pays on the
// provider's own Checkout page. Nothing changes here until the provider's signed webhook says so.

import { eq } from "drizzle-orm";
import type pg from "pg";
import { schema, withAdmin } from "@vap/db";
import type { BillingConfig, Stripe } from "./provider.js";
import { notForSale, pricesFor } from "./sync.js";

const { plans, subscriptions } = schema;

export interface CheckoutInput {
  tenantId: string;
  planKey: string;
  email: string;
  successUrl: string;
  cancelUrl: string;
  /** Confirming a plan during a trial (B7): the card is taken now, the first charge waits for this date. */
  trialEnd?: Date;
}

export async function startCheckout(pool: pg.Pool, stripe: Stripe, config: BillingConfig, input: CheckoutInput): Promise<{ url: string; sessionId: string }> {
  const { plan, sub } = await withAdmin(pool, async (db) => {
    const [plan] = await db.select().from(plans).where(eq(plans.key, input.planKey));
    const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.tenantId, input.tenantId));
    return { plan, sub };
  });
  if (!plan) throw new Error(`Plan ${input.planKey} does not exist`);
  const reason = notForSale(plan);
  if (reason) throw new Error(`Plan ${input.planKey} is not for sale: ${reason}`);
  // The plan's synced provider price (B4), so receipts and the provider's dashboard name the plan.
  const { priceId: price, overagePriceId } = await pricesFor(pool, stripe, config, plan.key);

  let customerId = sub?.providerCustomerId ?? null;
  if (!customerId) {
    const customer = await stripe.customers.create({ email: input.email, metadata: { tenant_id: input.tenantId } });
    customerId = customer.id;
    await withAdmin(pool, (db) =>
      db.update(subscriptions).set({ providerCustomerId: customerId, provider: "stripe", updatedAt: new Date(), updatedBy: "billing:checkout" }).where(eq(subscriptions.tenantId, input.tenantId)),
    );
  }

  // "confirmed": the owner chose this plan with a card (B7); a free trial is not confirmed yet.
  const metadata = { tenant_id: input.tenantId, plan_key: plan.key, confirmed: input.trialEnd || !(plan.trialDays > 0 && !sub?.providerSubscriptionId) ? "yes" : "no" };
  const freeTrial = plan.trialDays > 0 && !sub?.providerSubscriptionId && !input.trialEnd;
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    client_reference_id: input.tenantId,
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    metadata,
    // Extra minutes (B6) are a metered line: charged from the meter, never more than the owner's limit.
    line_items: [{ price, quantity: 1 }, ...(overagePriceId ? [{ price: overagePriceId }] : [])],
    ...(freeTrial ? { payment_method_collection: "if_required" as const } : {}),
    subscription_data: {
      metadata,
      ...(freeTrial
        ? {
            trial_period_days: plan.trialDays,
            // No-surprise rule (B7): a free trial takes no card and ends without a charge. The
            // owner confirms a plan (and adds a card) to keep the agent answering.
            trial_settings: { end_behavior: { missing_payment_method: "cancel" as const } },
          }
        : {}),
      ...(input.trialEnd && input.trialEnd.getTime() > Date.now() + 60_000 ? { trial_end: Math.floor(input.trialEnd.getTime() / 1000) } : {}),
    },
  });
  if (!session.url) throw new Error("The provider returned no checkout page");
  return { url: session.url, sessionId: session.id };
}

/** The provider's page where an owner updates the card, sees invoices or cancels. */
export async function portalSession(pool: pg.Pool, stripe: Stripe, tenantId: string, returnUrl: string): Promise<string> {
  const [sub] = await withAdmin(pool, (db) => db.select().from(subscriptions).where(eq(subscriptions.tenantId, tenantId)));
  if (!sub?.providerCustomerId) throw new Error("This business has no billing account yet");
  const session = await stripe.billingPortal.sessions.create({ customer: sub.providerCustomerId, return_url: returnUrl });
  return session.url;
}
