import WebSocket from "ws";
import { buildInstructions, greeting } from "../agent.js";
import type { BusinessProfile } from "../businesses/fumifaster.js";

export class RealtimeService {
  constructor(private readonly key: string, private readonly model: string) {}

  async accept(callId: string, profile: BusinessProfile): Promise<void> {
    const response = await fetch(
      `https://api.openai.com/v1/realtime/calls/${encodeURIComponent(callId)}/accept`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${this.key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ type: "realtime", model: this.model, instructions: buildInstructions(profile) }),
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!response.ok) throw new Error(`Accept failed: HTTP ${response.status}`);
  }

  greet(callId: string, profile: BusinessProfile): void {
    const url = new URL("wss://api.openai.com/v1/realtime");
    url.searchParams.set("call_id", callId);
    const ws = new WebSocket(url, {
      headers: { Authorization: `Bearer ${this.key}` },
      handshakeTimeout: 10000,
      maxPayload: 2 * 1024 * 1024,
    });
    const timeout = setTimeout(() => {
      console.error("Greeting timed out");
      ws.terminate();
    }, 120000);
    ws.once("open", () => ws.send(JSON.stringify(greeting(profile))));
    ws.on("message", (raw) => {
      try {
        const event = JSON.parse(raw.toString()) as { type?: string; response?: { status?: string } };
        if (event.type === "response.done") {
          console.info("Greeting status:", event.response?.status === "completed" ? "completed" : "not completed");
          ws.close();
        } else if (event.type === "error") {
          console.error("Realtime event error");
          ws.close();
        }
      } catch {
        console.error("Invalid realtime event");
      }
    });
    ws.on("error", () => console.error("Sideband socket error"));
    ws.once("close", () => clearTimeout(timeout));
  }
}
