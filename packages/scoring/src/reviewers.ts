// AI reviewers behind one interface. The fake is used in development and tests (gate D4
// default: no AI spending until the owner picks the real model after trying it on test calls).
import { REVIEW_PROMPT_V1 } from "./rubric.js";
import { reviewOutputSchema, type ReviewInput, type ReviewOutput, type Reviewer, type ReviewUsage } from "./types.js";

/** Phrases that mean the agent could not answer from the context. */
const COULD_NOT_ANSWER = /(no tengo (esa |ese |la |el )?(información|precio|dato)|no tengo precios|no puedo confirmar|no tengo confirmad|le recomiendo llamar|consultar al técnico|i don'?t have (that |the )?(information|price|prices|details)|i can'?t confirm|please call the published|ask the technician)/i;

/**
 * Deterministic stand-in for the AI review. It does not judge content: it rates 4 everywhere,
 * names the call after the caller's first question, and lists caller questions the agent
 * answered with "I don't have that". Enough to exercise the whole pipeline without a key.
 */
export class FakeReviewer implements Reviewer {
  readonly model = "fake-reviewer-v1";

  async review(input: ReviewInput): Promise<{ output: ReviewOutput; usage: null }> {
    const caller = input.lines.filter((l) => l.speaker === "caller");
    const firstQuestion = caller.find((l) => l.text.includes("?")) ?? caller[0];
    const unanswered: ReviewOutput["unanswered"] = [];
    for (let i = 0; i < input.lines.length - 1; i++) {
      const q = input.lines[i]!;
      const a = input.lines[i + 1]!;
      if (q.speaker === "caller" && q.text.includes("?") && a.speaker === "agent" && COULD_NOT_ANSWER.test(a.text)) {
        unanswered.push({ question: q.text, line: q.seq });
      }
    }
    const cited = input.lines.filter((l) => l.speaker === "agent").map((l) => l.seq).slice(0, 3);
    const c = (reason: string) => ({ rating: 4, reason, lines: cited });
    const output: ReviewOutput = {
      criteria: {
        accuracy: c("Fake review: not judged."),
        rules: c("Fake review: not judged; code checks still apply."),
        resolved: c("Fake review: not judged."),
        clarity: c("Fake review: not judged."),
      },
      topic: (firstQuestion?.text ?? "Llamada sin preguntas").replace(/[¿?]/g, "").trim().slice(0, 60) || "Llamada",
      summary: `Llamada de ${input.lines.length} líneas${unanswered.length ? `; ${unanswered.length} pregunta(s) sin respuesta` : ""}. (Resumen de prueba)`,
      unanswered,
    };
    return { output: reviewOutputSchema.parse(output), usage: null };
  }
}

/**
 * OpenAI review with a JSON schema response, checked again with Zod. NOT exercised yet:
 * the owner chooses the model (gate D4) and turns it on with SCORING_REVIEWER=openai.
 */
export class OpenAIReviewer implements Reviewer {
  constructor(
    private readonly apiKey: string,
    readonly model: string,
    private readonly apiBase = "https://api.openai.com/v1",
  ) {}

  async review(input: ReviewInput): Promise<{ output: ReviewOutput; usage: ReviewUsage | null }> {
    const transcript = input.lines.map((l) => `${l.seq}. ${l.speaker === "agent" ? "AGENT" : "CALLER (transcribed)"}: ${l.text}`).join("\n");
    const res = await fetch(`${this.apiBase}/responses`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(60_000),
      body: JSON.stringify({
        model: this.model,
        instructions: REVIEW_PROMPT_V1,
        input: `BUSINESS CONTEXT:\n${input.contextInstructions}\n\nTRANSCRIPT:\n${transcript}`,
        text: { format: { type: "json_schema", name: "call_review", strict: true, schema: JSON_SCHEMA } },
      }),
    });
    if (!res.ok) throw new Error(`Review request failed: HTTP ${res.status}`);
    const body = (await res.json()) as { output_text?: string; output?: Array<{ content?: Array<{ text?: string }> }>; usage?: { input_tokens?: number; output_tokens?: number } };
    const text = body.output_text ?? body.output?.flatMap((o) => o.content ?? []).map((c) => c.text ?? "").join("") ?? "";
    const output = reviewOutputSchema.parse(JSON.parse(text));
    const usage = body.usage ? { inputTokens: body.usage.input_tokens ?? 0, outputTokens: body.usage.output_tokens ?? 0 } : null;
    return { output, usage };
  }
}

const crit = {
  type: "object",
  additionalProperties: false,
  required: ["rating", "reason", "lines"],
  properties: { rating: { type: "integer", minimum: 1, maximum: 5 }, reason: { type: "string" }, lines: { type: "array", items: { type: "integer" } } },
};
const JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["criteria", "topic", "summary", "unanswered"],
  properties: {
    criteria: {
      type: "object",
      additionalProperties: false,
      required: ["accuracy", "rules", "resolved", "clarity"],
      properties: { accuracy: crit, rules: crit, resolved: crit, clarity: crit },
    },
    topic: { type: "string" },
    summary: { type: "string" },
    unanswered: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["question", "line"], properties: { question: { type: "string" }, line: { type: "integer" } } },
    },
  },
};

/** Pick the reviewer from settings. Default: the fake (gate D4). */
export function reviewerFromEnv(env: NodeJS.ProcessEnv = process.env): Reviewer {
  if (env.SCORING_REVIEWER === "openai") {
    if (!env.OPENAI_API_KEY || !env.SCORING_MODEL) throw new Error("SCORING_REVIEWER=openai needs OPENAI_API_KEY and SCORING_MODEL");
    return new OpenAIReviewer(env.OPENAI_API_KEY, env.SCORING_MODEL, env.OPENAI_API_BASE || undefined);
  }
  return new FakeReviewer();
}
