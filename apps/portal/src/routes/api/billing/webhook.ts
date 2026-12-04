import { createFileRoute } from "@tanstack/react-router";
import { handleWebhook } from "@vap/billing";
import { billing } from "../../../server/billing";
import { pool } from "../../../server/db";

/**
 * The billing provider's signed webhooks (billing plan B3). No sign-in: the Stripe-Signature
 * header proves the sender. The body is read as raw text because the signature covers its bytes.
 */
export const Route = createFileRoute("/api/billing/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { config, stripe } = billing();
        const raw = await request.text();
        const result = await handleWebhook(pool, stripe, raw, request.headers.get("stripe-signature"), config.webhookSecret);
        if (result.status !== 200) console.error(`billing webhook ${result.eventId ?? "?"}: ${result.outcome}`);
        return Response.json({ received: result.status === 200, outcome: result.outcome }, { status: result.status });
      },
    },
  },
});
