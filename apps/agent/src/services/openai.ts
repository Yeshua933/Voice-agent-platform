import WebSocket from "ws";
import { greeting, type BusinessProfile } from "@vap/context";

export interface RealtimeUrls {
  /** REST base, default https://api.openai.com/v1. Override only for local fakes. */
  apiBase: string;
  /** Sideband WebSocket URL, default wss://api.openai.com/v1/realtime. */
  realtimeUrl: string;
}

export class RealtimeService {
  constructor(
    private readonly key: string,
    private readonly model: string,
    private readonly urls: RealtimeUrls,
  ) {}

  private callUrl(callId: string, action: "accept" | "reject"): string {
    return `${this.urls.apiBase}/realtime/calls/${encodeURIComponent(callId)}/${action}`;
  }

  async accept(callId: string, instructions: string): Promise<void> {
    const response = await fetch(this.callUrl(callId, "accept"), {
      method: "POST",
      headers: { Authorization: `Bearer ${this.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ type: "realtime", model: this.model, instructions }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`Accept failed: HTTP ${response.status}`);
  }

  /** Decline a call (e.g. unknown number). SIP status 603 = decline. */
  async reject(callId: string): Promise<void> {
    const response = await fetch(this.callUrl(callId, "reject"), {
      method: "POST",
      headers: { Authorization: `Bearer ${this.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ status_code: 603 }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`Reject failed: HTTP ${response.status}`);
  }

  greet(callId: string, profile: BusinessProfile): void {
    const url = new URL(this.urls.realtimeUrl);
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
