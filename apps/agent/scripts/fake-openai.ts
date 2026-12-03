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

/** A step that waits for the agent's function_call_output before going on. */
const WAIT_FOR_TOOL_OUTPUT = { wait: "function_call_output" } as const;

const qa: Array<Record<string, unknown>> = [
  { type: "response.output_audio_transcript.done", transcript: "Hola, gracias por llamar. Soy el asistente virtual. ¿En qué le puedo ayudar?" },
  done({ text_tokens: 600, audio_tokens: 0 }, { audio_tokens: 150, text_tokens: 40 }),
  { type: "conversation.item.input_audio_transcription.completed", transcript: "¿Cuánto cuesta fumigar una casa?", ...said(2.4) },
  { type: "response.output_audio_transcript.done", transcript: "No tengo precios confirmados. Le recomiendo llamar al teléfono publicado." },
  done({ text_tokens: 650, audio_tokens: 200, cached_tokens_details: { text_tokens: 512 } }, { audio_tokens: 180, text_tokens: 45 }),
  { type: "conversation.item.input_audio_transcription.completed", transcript: "Muy bien, gracias.", ...said(1.2) },
  { type: "response.output_audio_transcript.done", transcript: "Con gusto. Que tenga buen día." },
  done({ text_tokens: 700, audio_tokens: 350, cached_tokens_details: { text_tokens: 640, audio_tokens: 200 } }, { audio_tokens: 90, text_tokens: 20 }),
];

// FAKE_OPENAI_SCENARIO=tool: the model calls the test tool with a phone number, then a tool the
// business has not turned on. The helper waits for the agent's answer to each and prints it.
const tool: Array<Record<string, unknown>> = [
  { type: "response.output_audio_transcript.done", transcript: "Hola, gracias por llamar. ¿En qué le puedo ayudar?" },
  done({ text_tokens: 600 }, { audio_tokens: 120, text_tokens: 30 }),
  { type: "conversation.item.input_audio_transcription.completed", transcript: "Prueba de herramienta. Mi número es 998 123 4567.", ...said(2) },
  { type: "response.function_call_arguments.done", name: "test_lookup", call_id: "call_fake_1", arguments: JSON.stringify({ topic: "zona", phone: "998 123 4567" }) },
  WAIT_FOR_TOOL_OUTPUT,
  { type: "response.output_audio_transcript.done", transcript: "Listo, la prueba funcionó." },
  done({ text_tokens: 700 }, { audio_tokens: 80, text_tokens: 20 }),
  { type: "response.function_call_arguments.done", name: "save_service_request", call_id: "call_fake_2", arguments: JSON.stringify({ name: "Ana", email: "ana@example.test" }) },
  WAIT_FOR_TOOL_OUTPUT,
  { type: "response.output_audio_transcript.done", transcript: "Gracias por su llamada." },
  done({ text_tokens: 720 }, { audio_tokens: 60, text_tokens: 15 }),
];

const script = process.env.FAKE_OPENAI_SCENARIO === "tool" ? tool : qa;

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
  // Messages from the agent after the greeting (tool outputs, response.create).
  const fromAgent: Array<Record<string, unknown>> = [];
  let greeted = false;
  ws.on("message", (raw) => {
    const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
    if (!greeted) {
      greeted = true;
      void play();
      return;
    }
    fromAgent.push(msg);
    const item = msg.item as { type?: string; call_id?: string; output?: string } | undefined;
    if (item?.type === "function_call_output") console.log(`agent answered ${item.call_id}: ${item.output}`);
  });
  const waitForToolOutput = async () => {
    for (let t = 0; t < 100; t++) {
      const i = fromAgent.findIndex((m) => (m.item as { type?: string } | undefined)?.type === "function_call_output");
      if (i >= 0) {
        fromAgent.splice(i, 1);
        return;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    console.log("no function_call_output from the agent within 10 s");
  };
  const play = async () => {
    for (const [i, event] of script.entries()) {
      if (event === WAIT_FOR_TOOL_OUTPUT) {
        await waitForToolOutput();
        continue;
      }
      await new Promise((r) => setTimeout(r, stepMs));
      ws.send(JSON.stringify({ event_id: `evt_fake_${i}`, item_id: `item_${i}`, ...event }));
    }
    await new Promise((r) => setTimeout(r, stepMs));
    ws.close(1000, "call ended");
    console.log("sideband closed (fake hang-up)");
  };
});

server.listen(port, "127.0.0.1", () => console.log(`Fake OpenAI on 127.0.0.1:${port}`));
