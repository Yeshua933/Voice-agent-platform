// One live call's sideband connection: turns OpenAI Realtime server events into
// transcript lines and call events. Never logs transcript text.

import type pg from "pg";
import type { ClaimedCall } from "./calls.js";
import {
  finishCallCost,
  recordCost,
  transcriptionComponents,
  turnComponents,
  type CostSettings,
  type TranscriptionUsage,
  type TurnUsage,
} from "./costs.js";
import { handleToolCall } from "./tools.js";
import { addCallEvent, addTranscriptLine, queueScoring, setCallStatus } from "./transcript.js";

/** The fields this session reads from Realtime server events (checked against openai SDK v6 types, 2026-12-02). */
interface ServerEvent {
  type?: string;
  transcript?: string;
  item_id?: string;
  response?: { status?: string; usage?: TurnUsage };
  usage?: TranscriptionUsage;
  name?: string;
  call_id?: string;
  arguments?: string;
  error?: { type?: string; code?: string };
}

export class CallSession {
  private queue: Promise<unknown> = Promise.resolve();
  private greeted = false;
  private ended = false;
  /** seq of the latest agent line, so a turn's cost sits next to what the agent said. */
  private lastAgentSeq: number | null = null;

  constructor(
    private readonly pool: pg.Pool,
    readonly call: ClaimedCall,
    private readonly openaiCallId: string,
    private readonly models: { realtime: string; transcription: string },
    private readonly costSettings: CostSettings,
  ) {}

  /** Run database writes for this call one at a time, in event order. A failed write is logged and skipped. */
  private enqueue(label: string, work: () => Promise<unknown>): void {
    this.queue = this.queue.then(work).catch((error: Error) => {
      console.error(`Call ${this.openaiCallId}: could not save ${label}: ${error.message}`);
    });
  }

  private endListeners: Array<() => void> = [];
  get isEnded(): boolean {
    return this.ended;
  }
  onEnd(listener: () => void): void {
    this.endListeners.push(listener);
  }

  /** Maximum call length reached (B0): the agent says a short goodbye before the hang-up. */
  sayGoodbyeForLength(): void {
    this.sendToOpenAI({
      type: "response.create",
      response: { instructions: "La llamada llegó a su duración máxima. Despídete en una frase: agradece la llamada e invita a llamar de nuevo si necesita algo más." },
    });
    this.enqueue("max length event", () => addCallEvent(this.pool, this.call, "max_length_reached"));
  }

  /** Sends events to OpenAI on the sideband socket; set once the socket is open. */
  sendToOpenAI: (event: Record<string, unknown>) => void = () => undefined;

  greetingSent(): void {
    this.enqueue("greeting event", () => addCallEvent(this.pool, this.call, "greeting_sent"));
  }

  handle(event: ServerEvent): void {
    switch (event.type) {
      case "conversation.item.input_audio_transcription.completed": {
        const text = event.transcript?.trim();
        const usage = event.usage;
        this.enqueue("caller line", async () => {
          const seq = text ? await addTranscriptLine(this.pool, this.call, { speaker: "caller", text }) : null;
          if (usage) {
            const components = transcriptionComponents(this.models.transcription, usage);
            await recordCost(this.pool, this.call, this.costSettings, { part: "caller_transcription", seq, components });
          }
        });
        break;
      }
      // GA name; the beta API used response.audio_transcript.done.
      case "response.output_audio_transcript.done":
      case "response.audio_transcript.done": {
        const text = event.transcript?.trim();
        if (text) {
          this.enqueue("agent line", async () => {
            this.lastAgentSeq = await addTranscriptLine(this.pool, this.call, { speaker: "agent", text });
          });
        }
        break;
      }
      case "conversation.item.input_audio_transcription.failed":
        this.enqueue("transcription failure", () => addCallEvent(this.pool, this.call, "transcription_failed"));
        break;
      case "response.done": {
        if (!this.greeted) {
          this.greeted = true;
          console.info(`Call ${this.openaiCallId}: greeting ${event.response?.status === "completed" ? "completed" : "not completed"}`);
        }
        const usage = event.response?.usage;
        if (usage) {
          // Queued after the agent line from the same response, so lastAgentSeq is that line.
          this.enqueue("turn cost", () =>
            recordCost(this.pool, this.call, this.costSettings, {
              part: "turn",
              seq: this.lastAgentSeq,
              components: turnComponents(this.models.realtime, usage),
            }),
          );
        }
        break;
      }
      case "response.function_call_arguments.done": {
        const { name, call_id: toolCallId } = event;
        if (!name || !toolCallId) break;
        const raw = event.arguments ?? "{}";
        this.enqueue("tool call", async () => {
          const output = await handleToolCall(this.pool, this.call, name, raw);
          // Give the model the result, then let it continue the conversation.
          this.sendToOpenAI({ type: "conversation.item.create", item: { type: "function_call_output", call_id: toolCallId, output: JSON.stringify(output) } });
          this.sendToOpenAI({ type: "response.create" });
        });
        break;
      }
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
    for (const listener of this.endListeners) listener();
    this.enqueue("hang-up", async () => {
      await addCallEvent(this.pool, this.call, "hang_up", { close_code: code });
      await setCallStatus(this.pool, this.call, "ended");
      await finishCallCost(this.pool, this.call, this.costSettings);
      await queueScoring(this.pool, this.call);
    });
    return this.queue;
  }
}
