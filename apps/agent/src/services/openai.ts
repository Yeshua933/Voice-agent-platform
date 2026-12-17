import WebSocket from "ws";
import type { CallAcceptParams } from "openai/resources/realtime/calls";
import { enabledToolDefinitions, greeting, transcriptionLanguage, type AgentLanguage, type BusinessProfile } from "@vap/context";

export interface RealtimeUrls {
  /** REST base, default https://api.openai.com/v1. Override only for local fakes. */
  apiBase: string;
  /** Sideband WebSocket URL, default wss://api.openai.com/v1/realtime. */
  realtimeUrl: string;
}

export interface SidebandHandlers {
  onOpen(): void;
  onEvent(event: Record<string, unknown>): void;
  onError(): void;
  onClose(code: number): void;
}

export class RealtimeService {
  constructor(
    private readonly key: string,
    private readonly model: string,
    private readonly transcriptionModel: string,
    private readonly urls: RealtimeUrls,
  ) {}

  private callUrl(callId: string, action: "accept" | "reject" | "hangup"): string {
    return `${this.urls.apiBase}/realtime/calls/${encodeURIComponent(callId)}/${action}`;
  }

  private async post(url: string, body: unknown, what: string): Promise<void> {
    const response = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`${what} failed: HTTP ${response.status}`);
  }

  /** Accept with the business's instructions and caller transcription in its spoken language (text only; no audio is stored). */
  async accept(callId: string, instructions: string, enabledTools: readonly string[] = [], language: AgentLanguage | null = "es-MX"): Promise<void> {
    const tools = enabledToolDefinitions(enabledTools).map((t) => ({ type: "function" as const, name: t.name, description: t.description, parameters: t.parameters }));
    const body: CallAcceptParams = {
      type: "realtime",
      model: this.model,
      instructions,
      audio: { input: { transcription: { model: this.transcriptionModel, ...(language ? { language: transcriptionLanguage(language) } : {}) } } },
      ...(tools.length ? { tools } : {}),
    };
    await this.post(this.callUrl(callId, "accept"), body, "Accept");
  }

  /** Decline a call (e.g. unknown number). SIP status 603 = decline. */
  async reject(callId: string): Promise<void> {
    await this.post(this.callUrl(callId, "reject"), { status_code: 603 }, "Reject");
  }

  /** End a call from our side (e.g. it reached the maximum length). */
  async hangup(callId: string): Promise<void> {
    await this.post(this.callUrl(callId, "hangup"), {}, "Hang up");
  }

  /**
   * Open the sideband socket for the whole call: send the greeting when it opens, pass every
   * server event on, and report the close (which is how the agent learns the call ended).
   */
  openSideband(callId: string, profile: BusinessProfile, handlers: SidebandHandlers): { send(event: Record<string, unknown>): void } {
    const url = new URL(this.urls.realtimeUrl);
    url.searchParams.set("call_id", callId);
    const ws = new WebSocket(url, {
      headers: { Authorization: `Bearer ${this.key}` },
      handshakeTimeout: 10000,
      maxPayload: 2 * 1024 * 1024,
    });
    ws.once("open", () => {
      ws.send(JSON.stringify(greeting(profile)));
      handlers.onOpen();
    });
    ws.on("message", (raw) => {
      try {
        handlers.onEvent(JSON.parse(raw.toString()) as Record<string, unknown>);
      } catch {
        console.error(`Call ${callId}: invalid realtime event`);
      }
    });
    ws.on("error", () => handlers.onError());
    ws.once("close", (code) => handlers.onClose(code));
    return {
      send: (event) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(event));
      },
    };
  }
}
