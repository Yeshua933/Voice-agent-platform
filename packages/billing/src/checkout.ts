// Starting a subscription (billing plan B3): the business picks a plan and pays on the
// provider's own Checkout page. Nothing changes here until the provider's signed webhook says so.

import { eq } from "drizzle-orm";
import type pg from "pg";
import { schema, withAdmin } from "@vap/db";
import type { Stripe } from "./provider.js";

const { plans, subscriptions } = schema;

export interface CheckoutInput {
  tenantId: string;
  planKey: string;
  email: string;
  successUrl: string;
  cancelUrl: string;
}

/** Peso amount ("799.00") to Stripe's smallest unit (79900 centavos). */
export function toCentavos(mxn: string): number {
  return Math.round(Number(mxn) * 100);
}

export async function startCheckout(pool: pg.Pool, stripe: Stripe, input: CheckoutInput): Promise<{ url: string; sessionId: string }> {
  const { plan, sub } = await withAdmin(pool, async (db) => {
    const [plan] = await db.select().from(plans).where(eq(plans.key, input.planKey));
    const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.tenantId, input.tenantId));
    return { plan, sub };
  });
  if (!plan || !plan.active) throw new Error(`Plan ${input.planKey} is not offered`);
  // Gate G1: placeholder prices are never sold.
  if (plan.placeholder) throw new Error(`Plan ${input.planKey} has placeholder prices and is not for sale yet`);
  if (toCentavos(plan.priceMxn) <= 0) throw new Error(`Plan ${input.planKey} is free; staff assign it`);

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
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "mxn",
          unit_amount: toCentavos(plan.priceMxn),
          recurring: { interval: "month" },
          product_data: { name: plan.name },
          tax_behavior: "inclusive",
        },
      },
    ],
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
