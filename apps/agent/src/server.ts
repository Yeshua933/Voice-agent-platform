import { createServer, type IncomingMessage } from "node:http";
import OpenAI from "openai";
import { connectionString, createPool, loadConfig } from "@vap/db";
import { claimCall, markCall } from "./calls.js";
import { RealtimeService } from "./services/openai.js";
import { calledNumber, maskedCaller } from "./sip.js";

const key = process.env.OPENAI_API_KEY;
const secret = process.env.OPENAI_WEBHOOK_SECRET;
if (!key || !secret) throw new Error("Set OPENAI_API_KEY and OPENAI_WEBHOOK_SECRET");
const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
const client = new OpenAI({ apiKey: key, webhookSecret: secret });
const realtime = new RealtimeService(key, process.env.OPENAI_REALTIME_MODEL || "gpt-realtime-2.1-mini", {
  apiBase: process.env.OPENAI_API_BASE || "https://api.openai.com/v1",
  realtimeUrl: process.env.OPENAI_REALTIME_URL || "wss://api.openai.com/v1/realtime",
});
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
  let claim: Awaited<ReturnType<typeof claimCall>>;
  try {
    claim = number
      ? await claimCall(pool, { openaiCallId, calledNumber: number, callerMasked: maskedCaller(event.data.sip_headers) })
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
  if (claim.kind === "unknown_number" || claim.kind === "no_published_context") {
    // Logged by ID only: never log phone numbers or caller details.
    console.warn(`Rejecting call ${openaiCallId}: ${claim.kind === "unknown_number" ? "unknown called number" : "no published context"}`);
    await realtime.reject(openaiCallId).catch(() => console.error(`Could not reject call ${openaiCallId}`));
    res.writeHead(200).end();
    return;
  }

  const call = claim.call;
  try {
    await realtime.accept(openaiCallId, call.instructions);
  } catch {
    console.error(`Call acceptance failed for ${openaiCallId}`);
    await markCall(pool, call, "failed").catch(() => console.error(`Could not mark call ${openaiCallId} failed`));
    res.writeHead(502).end("Could not accept call");
    return;
  }
  await markCall(pool, call, "live").catch(() => console.error(`Could not mark call ${openaiCallId} live`));
  try {
    realtime.greet(openaiCallId, call.profile);
  } catch {
    console.error("Could not initiate greeting");
  }
  console.info(`Accepted call ${openaiCallId} for tenant ${call.tenantId}`);
  res.writeHead(200).end();
});
server.requestTimeout = 15000;
server.listen(port, () => console.info(`Listening on port ${port}`));
