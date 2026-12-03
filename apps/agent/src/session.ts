// One live call's sideband connection: turns OpenAI Realtime server events into
// transcript lines and call events. Never logs transcript text.

import type pg from "pg";
import type { ClaimedCall } from "./calls.js";
import { addCallEvent, addTranscriptLine, setCallStatus } from "./transcript.js";

/** The fields this session reads from Realtime server events (checked against openai SDK v6 types, 2026-12-02). */
interface ServerEvent {
  type?: string;
  transcript?: string;
  item_id?: string;
  response?: { status?: string };
  error?: { type?: string; code?: string };
}

export class CallSession {
  private queue: Promise<unknown> = Promise.resolve();
  private greeted = false;
  private ended = false;

  constructor(
    private readonly pool: pg.Pool,
    readonly call: ClaimedCall,
    private readonly openaiCallId: string,
  ) {}

  /** Run database writes for this call one at a time, in event order. A failed write is logged and skipped. */
  private enqueue(label: string, work: () => Promise<unknown>): void {
    this.queue = this.queue.then(work).catch((error: Error) => {
      console.error(`Call ${this.openaiCallId}: could not save ${label}: ${error.message}`);
    });
  }

  greetingSent(): void {
    this.enqueue("greeting event", () => addCallEvent(this.pool, this.call, "greeting_sent"));
  }

  handle(event: ServerEvent): void {
    switch (event.type) {
      case "conversation.item.input_audio_transcription.completed": {
        const text = event.transcript?.trim();
        if (text) this.enqueue("caller line", () => addTranscriptLine(this.pool, this.call, { speaker: "caller", text }));
        break;
      }
      // GA name; the beta API used response.audio_transcript.done.
      case "response.output_audio_transcript.done":
      case "response.audio_transcript.done": {
        const text = event.transcript?.trim();
        if (text) this.enqueue("agent line", () => addTranscriptLine(this.pool, this.call, { speaker: "agent", text }));
        break;
      }
      case "conversation.item.input_audio_transcription.failed":
        this.enqueue("transcription failure", () => addCallEvent(this.pool, this.call, "transcription_failed"));
        break;
      case "response.done":
        if (!this.greeted) {
          this.greeted = true;
          console.info(`Call ${this.openaiCallId}: greeting ${event.response?.status === "completed" ? "completed" : "not completed"}`);
        }
        break;
      case "error":
        console.error(`Call ${this.openaiCallId}: realtime error ${event.error?.code ?? event.error?.type ?? "unknown"}`);
        this.enqueue("error event", () =>
          addCallEvent(this.pool, this.call, "realtime_error", { code: event.error?.code ?? event.error?.type ?? null }),
        );
        break;
    }
  }

  socketError(): void {
    this.enqueue("socket error event", () => addCallEvent(this.pool, this.call, "socket_error"));
  }

  /** The sideband socket closed: the call is over. Waits for earlier writes, then marks it ended. */
  closed(code: number): Promise<unknown> {
    if (this.ended) return this.queue;
    this.ended = true;
    this.enqueue("hang-up", async () => {
      await addCallEvent(this.pool, this.call, "hang_up", { close_code: code });
      await setCallStatus(this.pool, this.call, "ended");
    });
    return this.queue;
  }
}
