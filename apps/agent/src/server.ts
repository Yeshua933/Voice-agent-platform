import { createServer, type IncomingMessage } from "node:http";
import OpenAI from "openai";
import { connectionString, createPool, loadConfig } from "@vap/db";
import { agentLanguage } from "@vap/context";
import { claimCall } from "./calls.js";
import { CallSession } from "./session.js";
import { addCallEvent, setCallStatus, sweepAbandonedCalls } from "./transcript.js";
import { RealtimeService } from "./services/openai.js";
import { calledNumber, callerNumber, maskedCaller } from "./sip.js";
import { GuardSettings, RepeatCallerLimiter, budgetStopped } from "./guard.js";
import { recordGuardEvent } from "@vap/db";

const key = process.env.OPENAI_API_KEY;
const secret = process.env.OPENAI_WEBHOOK_SECRET;
if (!key || !secret) throw new Error("Set OPENAI_API_KEY and OPENAI_WEBHOOK_SECRET");
const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
const client = new OpenAI({ apiKey: key, webhookSecret: secret });
const models = {
  realtime: process.env.OPENAI_REALTIME_MODEL || "gpt-realtime-2.1-mini",
  // gpt-4o-mini-transcribe is marked Deprecated by OpenAI (checked 2026-12-03).
  transcription: process.env.OPENAI_TRANSCRIBE_MODEL || "gpt-realtime-whisper",
};
// Phone rates for the live estimate, one per billed leg (see docs/costs.md). The TwiML Bin route
// pays for the call into the local number and for the onward <Sip> leg to OpenAI. With an Elastic
// SIP trunk instead, set PHONE_RATE_SKU=twilio/us_local_inbound_sip.
const costSettings = { phoneSku: process.env.PHONE_RATE_SKU || "twilio/us_local_inbound_voice,twilio/us_sip_interface_outbound" };
const realtime = new RealtimeService(
  key,
  models.realtime,
  models.transcription,
  {
  apiBase: process.env.OPENAI_API_BASE || "https://api.openai.com/v1",
    realtimeUrl: process.env.OPENAI_REALTIME_URL || "wss://api.openai.com/v1/realtime",
  },
);
const pool = createPool(connectionString(loadConfig(), "runtime"));

async function rawBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > 1024 * 1024) throw new Error("Body too large");
    chunks.push(bytes);
  }
  return Buffer.concat(chunks).toString("utf8");
}

const server = createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" }).end('{"status":"ok"}');
    return;
  }
  if (req.method !== "POST" || req.url !== "/webhooks/openai") {
    res.writeHead(404).end();
    return;
  }
  let event: Awaited<ReturnType<typeof client.webhooks.unwrap>>;
  try {
    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) {
      if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(",") : value);
    }
    event = await client.webhooks.unwrap(await rawBody(req), headers);
  } catch {
    res.writeHead(400).end("Invalid webhook");
    return;
  }
  if (event.type !== "realtime.call.incoming") {
    res.writeHead(200).end();
    return;
  }
  const openaiCallId = event.data.call_id;
  const number = calledNumber(event.data.sip_headers);
  const caller = callerNumber(event.data.sip_headers);

  // Cost guard (B0): refuse before anything is recorded or accepted. Fails open: if the settings
  // cannot be read, the call goes ahead (a missed call costs the business more than a minute does).
  const refusal = await guardRefusal(openaiCallId, caller).catch(() => null);
  if (refusal) {
    console.warn(`Rejecting call ${openaiCallId}: ${refusal}`);
    await realtime.reject(openaiCallId).catch(() => console.error(`Could not reject call ${openaiCallId}`));
    await recordGuardEvent(pool, { kind: refusal, openaiCallId, detail: { calledNumber: number } }).catch(() => undefined);
    res.writeHead(200).end();
    return;
  }
  let claim: Awaited<ReturnType<typeof claimCall>>;
  try {
    claim = number
      ? await claimCall(pool, { openaiCallId, calledNumber: number, caller, callerMasked: maskedCaller(event.data.sip_headers) })
      : { kind: "unknown_number" };
  } catch {
    console.error(`Could not record call ${openaiCallId}`);
    res.writeHead(500).end("Could not record call");
    return;
  }

  if (claim.kind === "duplicate") {
    res.writeHead(200).end();
    return;
  }
  if (claim.kind !== "claimed") {
    // Logged by ID only: never log phone numbers or caller details.
    console.warn(`Rejecting call ${openaiCallId}: ${claim.kind}`);
    await realtime.reject(openaiCallId).catch(() => console.error(`Could not reject call ${openaiCallId}`));
    res.writeHead(200).end();
    return;
  }

  const call = claim.call;
  try {
    const language = agentLanguage(call.profile);
    const bilingual = language === "es-MX" && call.profile.englishOnRequest;
    await realtime.accept(openaiCallId, call.instructions, call.enabledTools, bilingual ? null : language);
  } catch {
    console.error(`Call acceptance failed for ${openaiCallId}`);
    await setCallStatus(pool, call, "failed").catch(() => console.error(`Could not mark call ${openaiCallId} failed`));
    res.writeHead(502).end("Could not accept call");
    return;
  }
  await setCallStatus(pool, call, "live").catch(() => console.error(`Could not mark call ${openaiCallId} live`));
  await addCallEvent(pool, call, "accepted").catch(() => console.error(`Could not log accept for ${openaiCallId}`));
  const session = new CallSession(pool, call, openaiCallId, models, costSettings);
  // Maximum call length (B0): ask the agent to say goodbye, then hang up a few seconds later.
  const maxMinutes = (await guard.get().catch(() => null))?.maxCallMinutes ?? 0;
  if (maxMinutes > 0) {
    const timer = setTimeout(() => {
      if (session.isEnded) return;
      session.sayGoodbyeForLength();
      void recordGuardEvent(pool, { kind: "max_length", tenantId: call.tenantId, openaiCallId, detail: { minutes: maxMinutes } }).catch(() => undefined);
      setTimeout(() => {
        if (!session.isEnded) void realtime.hangup(openaiCallId).catch(() => console.error(`Could not hang up call ${openaiCallId}`));
      }, goodbyeMs).unref();
    }, maxMinutes * 60_000 * lengthScale);
    timer.unref();
    session.onEnd(() => clearTimeout(timer));
  }
  try {
    const sideband = realtime.openSideband(openaiCallId, call.profile, {
      onOpen: () => session.greetingSent(),
      onEvent: (e) => session.handle(e),
      onError: () => {
        console.error(`Call ${openaiCallId}: sideband socket error`);
        session.socketError();
      },
      onClose: (code) => {
        void session.closed(code).then(() => console.info(`Call ${openaiCallId} ended`));
      },
    });
    session.sendToOpenAI = sideband.send;
  } catch {
    console.error(`Call ${openaiCallId}: could not open sideband socket`);
  }
  console.info(`Accepted call ${openaiCallId} for tenant ${call.tenantId}`);
  res.writeHead(200).end();
});
server.requestTimeout = 15000;

const guard = new GuardSettings(pool);
const repeatCallers = new RepeatCallerLimiter();
/** Test hook: scale the maximum call length down (e.g. 0.001) so a test call reaches it quickly. */
const lengthScale = Number(process.env.GUARD_LENGTH_SCALE ?? 1);
const goodbyeMs = Number(process.env.GUARD_GOODBYE_MS ?? 8000);

/** Why the cost guard refuses this call, or null to let it through. */
async function guardRefusal(openaiCallId: string, caller: string | null): Promise<"budget_stop" | "repeat_caller" | null> {
  const settings = await guard.get();
  if (await budgetStopped(pool, settings)) return "budget_stop";
  if (caller && !repeatCallers.check(caller, openaiCallId, settings.repeatCallerLimit, settings.repeatCallerWindowMinutes).allowed) return "repeat_caller";
  return null;
}
setInterval(() => {
  void guard.get().then((s) => repeatCallers.sweep(s.repeatCallerWindowMinutes)).catch(() => undefined);
}, 60_000).unref();
server.listen(port, () => console.info(`Listening on port ${port}`));

// Calls still ringing or live long after they started lost their socket (e.g. agent restart).
const abandonAfterMinutes = Number(process.env.CALL_ABANDON_AFTER_MINUTES ?? 120);
setInterval(() => {
  sweepAbandonedCalls(pool, abandonAfterMinutes)
    .then((n) => n > 0 && console.warn(`Marked ${n} call(s) abandoned`))
    .catch((error: Error) => console.error(`Abandoned-call sweep failed: ${error.message}`));
}, 60_000).unref();
