import { z } from "zod";

export interface TranscriptLine {
  seq: number;
  speaker: "caller" | "agent";
  text: string;
  at: Date;
}

export interface ReviewInput {
  /** The exact instructions the agent was given (the call's context version). */
  contextInstructions: string;
  lines: TranscriptLine[];
}

const rating = z.number().int().min(1).max(5);
const aiCriterion = z.object({ rating, reason: z.string().min(1).max(400), lines: z.array(z.number().int()).max(50) });

/** What the AI reviewer must return. Checked with Zod; anything else is rejected. */
export const reviewOutputSchema = z.object({
  criteria: z.object({ accuracy: aiCriterion, rules: aiCriterion, resolved: aiCriterion, clarity: aiCriterion }),
  topic: z.string().min(1).max(80),
  summary: z.string().min(1).max(500),
  unanswered: z.array(z.object({ question: z.string().min(1).max(300), line: z.number().int() })).max(20),
});
export type ReviewOutput = z.infer<typeof reviewOutputSchema>;

export interface ReviewUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface Reviewer {
  /** Stored with the score, e.g. "fake-v1" or "gpt-5-mini". */
  readonly model: string;
  review(input: ReviewInput): Promise<{ output: ReviewOutput; usage: ReviewUsage | null }>;
}

export interface CriterionResult {
  rating: number;
  reason: string;
  lines: number[];
  /** Weight actually applied (Tools' weight moves to Accuracy while the business has no tools). */
  weight: number;
}

export interface Flag {
  code: "invented_price" | "promised_appointment" | "tool_errors";
  message: string;
  lines: number[];
  hardFail: boolean;
}

export interface ScoreResult {
  overall: number;
  criteria: Record<string, CriterionResult>;
  flags: Flag[];
  topic: string;
  summary: string;
  unanswered: Array<{ question: string; line: number }>;
}
