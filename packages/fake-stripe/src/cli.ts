// Run the fake Stripe for local development: npm run fake-stripe
// Sends webhooks to the portal (PORTAL_URL/api/billing/webhook) signed with STRIPE_WEBHOOK_SECRET.
import { startFakeStripe } from "./server.js";

const port = Number(process.env.FAKE_STRIPE_PORT ?? 3400);
const portal = process.env.PORTAL_URL ?? "http://127.0.0.1:3300";
const secret = process.env.STRIPE_WEBHOOK_SECRET ?? "whsec_fake_development_only";
const fake = await startFakeStripe({ port, webhookUrl: `${portal}/api/billing/webhook`, webhookSecret: secret, log: (l) => console.info(l) });
console.info(`Fake Stripe on ${fake.url}; webhooks to ${portal}/api/billing/webhook. Nothing reaches Stripe.`);
