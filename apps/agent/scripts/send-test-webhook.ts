// Send a signed realtime.call.incoming webhook to the local agent, as OpenAI would.
// Usage: npm run webhook:test -w apps/agent -- [--to +16895881826] [--from +15555550123] [--call rtc_test_123]
// Uses OPENAI_WEBHOOK_SECRET and PORT from the repository-root .env. No real call is made.
import { randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import { sendIncomingCall } from "@vap/fake-realtime";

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
const res = await sendIncomingCall(url, secret, { callId: values.call!, to: values.to!, from: values.from! });
console.log(`call ${values.call} → HTTP ${res.status} ${res.text}`);
