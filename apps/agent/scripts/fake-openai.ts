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

const script: Array<Record<string, unknown>> = [
  { type: "response.output_audio_transcript.done", transcript: "Hola, gracias por llamar. Soy el asistente virtual. ¿En qué le puedo ayudar?" },
  { type: "response.done", response: { status: "completed" } },
  { type: "conversation.item.input_audio_transcription.completed", transcript: "¿Cuánto cuesta fumigar una casa?" },
  { type: "response.output_audio_transcript.done", transcript: "No tengo precios confirmados. Le recomiendo llamar al teléfono publicado." },
  { type: "response.done", response: { status: "completed" } },
  { type: "conversation.item.input_audio_transcription.completed", transcript: "Muy bien, gracias." },
  { type: "response.output_audio_transcript.done", transcript: "Con gusto. Que tenga buen día." },
  { type: "response.done", response: { status: "completed" } },
];

const server = createServer((req, res) => {
  console.log(`${req.method} ${req.url}`);
  res.writeHead(200, { "Content-Type": "application/json" }).end("{}");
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
