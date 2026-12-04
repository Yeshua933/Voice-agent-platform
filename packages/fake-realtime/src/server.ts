// Fake OpenAI Realtime for tests and local runs: the REST call endpoints (accept, reject) and
// the sideband WebSocket, replaying a fixture. Records what the agent sent so tests can check it.
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { WebSocketServer, type WebSocket } from "ws";
import type { Fixture } from "./fixture.js";

export interface RestRequest {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
}

export interface FakeRealtime {
  /** e.g. http://127.0.0.1:41234/v1, for OPENAI_API_BASE */
  apiBase: string;
  /** e.g. ws://127.0.0.1:41234/v1/realtime, for OPENAI_REALTIME_URL */
  realtimeUrl: string;
  /** Accept/reject requests the agent made, in order. */
  requests: RestRequest[];
  /** Messages the agent sent on the sideband socket, in order. */
  sideband: Array<Record<string, unknown>>;
  /** Resolves when the fixture has finished playing for a call. */
  finished: (callId: string) => Promise<void>;
  close: () => Promise<void>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function startFakeRealtime(options: {
  /** The fixture every call plays, unless fixtureFor picks one by call ID. */
  fixture: Fixture;
  fixtureFor?: (callId: string) => Fixture | undefined;
  port?: number;
  log?: (line: string) => void;
  /** HTTP status to answer an accept with (default 200), e.g. 500 to test a failed accept. */
  acceptStatus?: (callId: string) => number;
}): Promise<FakeRealtime> {
  const log = options.log ?? (() => undefined);
  const requests: RestRequest[] = [];
  const sideband: Array<Record<string, unknown>> = [];
  const done = new Map<string, { promise: Promise<void>; resolve: () => void }>();
  const finishedFor = (callId: string) => {
    if (!done.has(callId)) {
      let resolve!: () => void;
      const promise = new Promise<void>((r) => (resolve = r));
      done.set(callId, { promise, resolve });
    }
    return done.get(callId)!;
  };

  const sockets = new Map<string, WebSocket>();
  const server: Server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      let body: Record<string, unknown> | null = null;
      try {
        body = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
      } catch {
        body = null;
      }
      requests.push({ method: req.method ?? "", url: req.url ?? "", body });
      // Hang-up from the agent (e.g. maximum call length): close that call's sideband socket.
      const hangup = (req.url ?? "").match(/\/realtime\/calls\/([^/]+)\/hangup$/);
      if (hangup) sockets.get(decodeURIComponent(hangup[1]!))?.close(1000);
      const accept = (req.url ?? "").match(/\/realtime\/calls\/([^/]+)\/accept$/);
      const status = accept ? (options.acceptStatus?.(decodeURIComponent(accept[1]!)) ?? 200) : 200;
      log(`${req.method} ${req.url} → ${status}`);
      res.writeHead(status, { "Content-Type": "application/json" }).end(status === 200 ? "{}" : '{"error":"fake failure"}');
    });
  });

  const wss = new WebSocketServer({ server, path: "/v1/realtime" });
  wss.on("connection", (ws: WebSocket, req) => {
    const callId = new URL(req.url ?? "", "http://x").searchParams.get("call_id") ?? "unknown";
    log(`sideband open for ${callId}`);
    sockets.set(callId, ws);
    ws.once("close", () => sockets.delete(callId));
    const toolOutputs: Array<Record<string, unknown>> = [];
    let started = false;
    ws.on("message", (data) => {
      const msg = JSON.parse(data.toString()) as Record<string, unknown>;
      sideband.push({ call_id: callId, ...msg });
      const item = msg.item as { type?: string } | undefined;
      if (item?.type === "function_call_output") toolOutputs.push(msg);
      // The first message is the agent's greeting request: start the fixture.
      if (!started) {
        started = true;
        void play();
      }
    });
    const fixture = options.fixtureFor?.(callId) ?? options.fixture;
    const play = async () => {
      let i = 0;
      for (const step of fixture.steps) {
        if ("wait" in step) {
          const until = Date.now() + (step.timeout_ms ?? 5000);
          while (toolOutputs.length === 0 && Date.now() < until) await sleep(20);
          if (toolOutputs.length === 0) log(`no ${step.wait} within ${step.timeout_ms ?? 5000} ms`);
          toolOutputs.shift();
          continue;
        }
        await sleep(step.after_ms ?? 0);
        if ("close" in step) {
          ws.close(step.close, "call ended");
          log(`sideband closed for ${callId} (${step.close})`);
          finishedFor(callId).resolve();
          return;
        }
        if (ws.readyState !== ws.OPEN) break;
        ws.send(JSON.stringify({ event_id: `evt_${fixture.name}_${i}`, ...step.event }));
        i++;
      }
      if (ws.readyState === ws.OPEN) ws.close(1000, "call ended");
      log(`sideband closed for ${callId}`);
      finishedFor(callId).resolve();
    };
  });

  await new Promise<void>((r) => server.listen(options.port ?? 0, "127.0.0.1", r));
  const { port } = server.address() as AddressInfo;
  return {
    apiBase: `http://127.0.0.1:${port}/v1`,
    realtimeUrl: `ws://127.0.0.1:${port}/v1/realtime`,
    requests,
    sideband,
    finished: (callId) => finishedFor(callId).promise,
    close: async () => {
      for (const c of wss.clients) c.terminate();
      await new Promise<void>((r) => wss.close(() => r()));
      await new Promise<void>((r) => server.close(() => r()));
    },
  };
}
