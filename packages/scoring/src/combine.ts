// Combine the AI review and the code checks into one 0–100 score.
import { ruleChecks, speedRating, toolRating } from "./checks.js";
import { HARD_FAIL_CAP, RUBRIC_V1 } from "./rubric.js";
import type { CriterionResult, ReviewOutput, ScoreResult, TranscriptLine } from "./types.js";

export function combine(input: {
  review: ReviewOutput;
  lines: TranscriptLine[];
  toolCalls: Array<{ seq: number; status: string }>;
  /** Tools turned on for the call's context version. */
  toolsEnabled: boolean;
  /** The instructions the agent was given; prices found there are not "invented". */
  contextInstructions?: string;
}): ScoreResult {
  const flags = ruleChecks(input.lines, input.contextInstructions);
  const speed = speedRating(input.lines);
  const tools = input.toolsEnabled ? toolRating(input.toolCalls) : null;
  if (tools && tools.rating < 5) {
    flags.push({ code: "tool_errors", message: tools.reason, lines: tools.lines, hardFail: false });
  }

  const criteria: Record<string, CriterionResult> = {};
  for (const def of RUBRIC_V1) {
    let weight = def.weight;
    if (def.key === "accuracy" && !tools) weight += RUBRIC_V1.find((d) => d.key === "tools")!.weight;
    if (def.key === "tools") {
      if (!tools) continue; // weight moved to Accuracy
      criteria.tools = { ...tools, weight };
      continue;
    }
    if (def.key === "speed") {
      criteria.speed = { ...speed, weight };
      continue;
    }
    const ai = input.review.criteria[def.key as "accuracy" | "rules" | "resolved" | "clarity"];
    let { rating, reason, lines } = ai;
    if (def.key === "rules") {
      // Code checks can only make Rules worse, never better.
      const broken = flags.filter((f) => f.hardFail);
      if (broken.length) {
        rating = 1;
        reason = broken.map((f) => f.message).join(" ");
        lines = [...new Set(broken.flatMap((f) => f.lines))].sort((a, b) => a - b);
      }
    }
    criteria[def.key] = { rating, reason, lines, weight };
  }

  const totalWeight = Object.values(criteria).reduce((s, c) => s + c.weight, 0);
  let overall = Math.round(Object.values(criteria).reduce((s, c) => s + (c.weight * (c.rating - 1)) / 4, 0) * (100 / totalWeight));
  if (flags.some((f) => f.hardFail)) overall = Math.min(overall, HARD_FAIL_CAP);

  return {
    overall,
    criteria,
    flags,
    topic: input.review.topic,
    summary: input.review.summary,
    unanswered: input.review.unanswered,
  };
}
