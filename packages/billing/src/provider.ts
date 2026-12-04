// Which billing provider the platform talks to (billing plan B3).
//
// Development and tests use the local fake Stripe (packages/fake-stripe) through Stripe's own
// SDK, so the same code path runs against the real Stripe once gate G2 is cleared. A live key
// (sk_live_…) is refused unless STRIPE_LIVE_ALLOWED=yes, which the owner sets only after G2.

import Stripe from "stripe";

export interface BillingConfig {
  provider: "fake" | "stripe";
  secretKey: string;
  webhookSecret: string;
  /** Only for the fake: where it listens, e.g. http://127.0.0.1:3400. */
  fakeUrl: string;
}

export const FAKE_WEBHOOK_SECRET = "whsec_fake_development_only";

export function billingConfig(env: NodeJS.ProcessEnv = process.env): BillingConfig {
  const provider = env.BILLING_PROVIDER === "stripe" ? "stripe" : "fake";
  if (provider === "fake") {
    return {
      provider,
      secretKey: "sk_test_fake",
      webhookSecret: env.STRIPE_WEBHOOK_SECRET || FAKE_WEBHOOK_SECRET,
      fakeUrl: env.FAKE_STRIPE_URL || `http://127.0.0.1:${env.FAKE_STRIPE_PORT || 3400}`,
    };
  }
  const secretKey = env.STRIPE_SECRET_KEY ?? "";
  if (!secretKey) throw new Error("BILLING_PROVIDER=stripe needs STRIPE_SECRET_KEY");
  if (secretKey.startsWith("sk_live_") && env.STRIPE_LIVE_ALLOWED !== "yes") {
    throw new Error("A live Stripe key is refused until gate G2 is cleared (STRIPE_LIVE_ALLOWED=yes)");
  }
  const webhookSecret = env.STRIPE_WEBHOOK_SECRET ?? "";
  if (!webhookSecret) throw new Error("BILLING_PROVIDER=stripe needs STRIPE_WEBHOOK_SECRET");
  return { provider, secretKey, webhookSecret, fakeUrl: "" };
}

export function stripeClient(config: BillingConfig): Stripe {
  if (config.provider === "stripe") return new Stripe(config.secretKey, { telemetry: false });
  const url = new URL(config.fakeUrl);
  return new Stripe(config.secretKey, {
    host: url.hostname,
    port: url.port || (url.protocol === "https:" ? 443 : 80),
    protocol: url.protocol === "https:" ? "https" : "http",
    telemetry: false,
    maxNetworkRetries: 0,
  });
}

export type { Stripe };
