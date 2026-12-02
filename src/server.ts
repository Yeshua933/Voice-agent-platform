import { createServer, type IncomingMessage } from "node:http";
import OpenAI from "openai";
import { fumifaster } from "./businesses/fumifaster.js";
import { RealtimeService } from "./services/openai.js";
import { CallRegistry } from "./call-registry.js";

const key = process.env.OPENAI_API_KEY;
const secret = process.env.OPENAI_WEBHOOK_SECRET;
if (!key || !secret) throw new Error("Set OPENAI_API_KEY and OPENAI_WEBHOOK_SECRET");
const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
const client = new OpenAI({ apiKey: key, webhookSecret: secret });
const realtime = new RealtimeService(key, process.env.OPENAI_REALTIME_MODEL || "gpt-realtime-2.1-mini");
const registry = new CallRegistry();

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
  const callId = event.data.call_id;
  try {
    await registry.acceptOnce(callId, async () => {
      await realtime.accept(callId, fumifaster);
      try { realtime.greet(callId, fumifaster); }
      catch { console.error("Could not initiate greeting"); }
      console.info("Accepted pilot call");
    });
    res.writeHead(200).end();
  } catch {
    console.error("Call acceptance failed");
    res.writeHead(502).end("Could not accept call");
  }
});
server.requestTimeout = 15000;
server.listen(port, () => console.info(`Listening on port ${port}`));
