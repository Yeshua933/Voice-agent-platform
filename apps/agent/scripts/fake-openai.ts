// Dev helper: a minimal stand-in for OpenAI Realtime, for smoke checks without a phone or key.
// Answers accept/reject with 200 and, on the sideband socket, plays a short scripted call
// (made-up text), then hangs up. Iteration I2 replaces this with recorded fixtures.
//
// Usage: npm run fake-openai -w apps/agent   (listens on 127.0.0.1:3198)
// Point the agent at it with OPENAI_API_BASE=http://127.0.0.1:3198/v1 and
// OPENAI_REALTIME_URL=ws://127.0.0.1:3198/v1/realtime in .env.

import { createServer } from "node:http";
import { WebSocketServer } from "ws";

const port = Number(process.env.FAKE_OPENAI_PORT ?? 3198);
const stepMs = Number(process.env.FAKE_OPENAI_STEP_MS ?? 700);

// Usage numbers are made up but shaped like the real events, so cost capture can be checked by hand.
const done = (input: object, output: object) => ({ type: "response.done", response: { status: "completed", usage: { input_token_details: input, output_token_details: output } } });
const said = (seconds: number) => ({ usage: { type: "duration", seconds } });

const script: Array<Record<string, unknown>> = [
  { type: "response.output_audio_transcript.done", transcript: "Hola, gracias por llamar. Soy el asistente virtual. ¿En qué le puedo ayudar?" },
  done({ text_tokens: 600, audio_tokens: 0 }, { audio_tokens: 150, text_tokens: 40 }),
  { type: "conversation.item.input_audio_transcription.completed", transcript: "¿Cuánto cuesta fumigar una casa?", ...said(2.4) },
  { type: "response.output_audio_transcript.done", transcript: "No tengo precios confirmados. Le recomiendo llamar al teléfono publicado." },
  done({ text_tokens: 650, audio_tokens: 200, cached_tokens_details: { text_tokens: 512 } }, { audio_tokens: 180, text_tokens: 45 }),
  { type: "conversation.item.input_audio_transcription.completed", transcript: "Muy bien, gracias.", ...said(1.2) },
  { type: "response.output_audio_transcript.done", transcript: "Con gusto. Que tenga buen día." },
  done({ text_tokens: 700, audio_tokens: 350, cached_tokens_details: { text_tokens: 640, audio_tokens: 200 } }, { audio_tokens: 90, text_tokens: 20 }),
];

const server = createServer((req, res) => {
  let body = "";
  req.on("data", (chunk) => (body += chunk));
  req.on("end", () => {
    // For accept requests, show which business hours the agent was given (business data, not caller data).
    let hours = "";
    try {
      const instructions = (JSON.parse(body || "{}") as { instructions?: string }).instructions ?? "";
      hours = instructions.split("\n").find((l) => l.startsWith("Horario:")) ?? "";
    } catch {
      // not JSON
    }
    console.log(`${req.method} ${req.url}${hours ? ` | ${hours}` : ""}`);
    res.writeHead(200, { "Content-Type": "application/json" }).end("{}");
  });
});

const wss = new WebSocketServer({ server, path: "/v1/realtime" });
wss.on("connection", (ws, req) => {
  console.log(`sideband open ${req.url}`);
  ws.once("message", async () => {
    // First message is the agent's greeting request; play the call.
    for (const [i, event] of script.entries()) {
      await new Promise((r) => setTimeout(r, stepMs));
      ws.send(JSON.stringify({ event_id: `evt_fake_${i}`, item_id: `item_${i}`, ...event }));
    }
    await new Promise((r) => setTimeout(r, stepMs));
    ws.close(1000, "call ended");
    console.log("sideband closed (fake hang-up)");
  });
});

server.listen(port, "127.0.0.1", () => console.log(`Fake OpenAI on 127.0.0.1:${port}`));
