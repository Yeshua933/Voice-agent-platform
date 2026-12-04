// The billing provider for this portal process (billing plan B3): the local fake Stripe unless
// BILLING_PROVIDER=stripe. Created on first use so a missing key fails the billing pages only.
import { billingConfig, stripeClient, type BillingConfig, type Stripe } from "@vap/billing";

let cached: { config: BillingConfig; stripe: Stripe } | null = null;

export function billing() {
  if (!cached) {
    const config = billingConfig();
    cached = { config, stripe: stripeClient(config) };
  }
  return cached;
}
