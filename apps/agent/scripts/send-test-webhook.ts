// Send a signed realtime.call.incoming webhook to the local agent, as OpenAI would.
// Usage: npm run webhook:test -w apps/agent -- [--to +16895881826] [--from +15555550123] [--call rtc_test_123]
// Uses OPENAI_WEBHOOK_SECRET and PORT from the repository-root .env. No real call is made.

import { createHmac, randomUUID } from "node:crypto";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    to: { type: "string", default: "+16895881826" },
    from: { type: "string", default: "+15555550123" },
    call: { type: "string", default: `rtc_test_${randomUUID().slice(0, 8)}` },
    url: { type: "string" },
  },
});

const secret = process.env.OPENAI_WEBHOOK_SECRET;
if (!secret?.startsWith("whsec_")) throw new Error("Set OPENAI_WEBHOOK_SECRET (whsec_...) in .env");
const url = values.url ?? `http://127.0.0.1:${process.env.PORT ?? 3000}/webhooks/openai`;

const body = JSON.stringify({
  id: `evt_${randomUUID().replaceAll("-", "")}`,
  object: "event",
  type: "realtime.call.incoming",
  created_at: Math.floor(Date.now() / 1000),
  data: {
    call_id: values.call,
    sip_headers: [
      { name: "From", value: `"Test caller" <sip:${values.from}@test.invalid>;tag=1` },
      { name: "To", value: "<sip:proj_test@sip.api.openai.com>" },
      { name: "X-Called-Number", value: values.to },
    ],
  },
});

// Standard Webhooks signature, which the OpenAI SDK's webhooks.unwrap() verifies.
const id = `msg_${randomUUID()}`;
const timestamp = Math.floor(Date.now() / 1000).toString();
const key = Buffer.from(secret.slice("whsec_".length), "base64");
const signature = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64");

const response = await fetch(url, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "webhook-id": id,
    "webhook-timestamp": timestamp,
    "webhook-signature": `v1,${signature}`,
  },
  body,
});
console.log(`call ${values.call} → HTTP ${response.status} ${await response.text()}`);
