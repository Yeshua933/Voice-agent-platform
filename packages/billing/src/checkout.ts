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

  const metadata = { tenant_id: input.tenantId, plan_key: plan.key };
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    client_reference_id: input.tenantId,
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    metadata,
    // Extra minutes (B6) are a metered line: charged from the meter, never more than the owner's limit.
    line_items: [{ price, quantity: 1 }, ...(overagePriceId ? [{ price: overagePriceId }] : [])],
    subscription_data: { metadata, ...(plan.trialDays > 0 && !sub?.providerSubscriptionId ? { trial_period_days: plan.trialDays } : {}) },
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
