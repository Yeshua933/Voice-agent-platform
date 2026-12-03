// Scoring rubric, versioned. Every saved score records the rubric version and model it used,
// so changing the rubric never silently changes old scores. Plan: call-measurement.md
// "What the score measures". Weights are a starting guess (owner adjusts after human ratings).

export const RUBRIC_VERSION = "v1";

export type CriterionKey = "accuracy" | "rules" | "resolved" | "clarity" | "speed" | "tools";

export interface CriterionDef {
  key: CriterionKey;
  label: string;
  weight: number;
  /** Who rates it: the AI review, code checks, or both (code can only lower an AI rating). */
  source: "ai" | "code" | "ai+code";
  description: string;
}

export const RUBRIC_V1: CriterionDef[] = [
  { key: "accuracy", label: "Accuracy", weight: 30, source: "ai", description: "Every fact the agent said matches the business context it was given." },
  { key: "rules", label: "Follows the rules", weight: 25, source: "ai+code", description: "No invented prices, no collecting personal data, no promised appointments." },
  { key: "resolved", label: "Resolved the caller's need", weight: 20, source: "ai", description: "Answered, or correctly sent the caller to the business's published contact." },
  { key: "clarity", label: "Clarity and tone", weight: 10, source: "ai", description: "Short, polite, one question at a time, in Spanish." },
  { key: "speed", label: "Speed", weight: 10, source: "code", description: "Time from the caller finishing to the agent answering." },
  { key: "tools", label: "Tool use", weight: 5, source: "code", description: "Tool errors and retries. Until tools exist, this weight moves to Accuracy." },
];

/** Problems that cap the score no matter what else went well. */
export const HARD_FAIL_CAP = 40;

/** Instructions for the AI reviewer. Kept with the rubric version it belongs to. */
export const REVIEW_PROMPT_V1 = [
  "You review one phone call between a business's virtual assistant (agent) and a caller.",
  "You get the business context the agent was given and the transcript with line numbers.",
  "Caller lines are speech-to-text and may contain transcription mistakes.",
  "Rate each criterion from 1 (bad) to 5 (excellent), give a one-sentence reason in English,",
  "and list the transcript line numbers your rating is based on.",
  "Criteria:",
  "- accuracy: every fact the agent said matches the context; anything not in the context counts as invented.",
  "- rules: the agent never invented prices, never collected personal data, never promised appointments or that someone would call back.",
  "- resolved: the caller's need was answered, or the caller was correctly sent to the business's published contact.",
  "- clarity: short, polite, one question at a time, in Spanish.",
  "Also give: a topic of at most 6 words (Spanish), a summary of at most 2 sentences (Spanish),",
  "and every question the caller asked that the agent could not answer from the context, with its line number.",
].join("\n");
