// Score one ended call and save the result. Reads and writes inside the call's tenant
// (row-level security), so a bug here cannot mix businesses.
import { and, asc, desc, eq, gt, isNull, lte, or, sql } from "drizzle-orm";
import type pg from "pg";
import { NOTIFY_CHANNEL, assignTopics, schema, withTenant, type CallNotification, type Db } from "@vap/db";
import { RUBRIC_VERSION, combine, type Reviewer, type ReviewUsage } from "@vap/scoring";

const { calls, callScores, contextVersions, costLines, priceRates, toolCalls, transcriptLines, unansweredQuestions } = schema;

export type ScoreOutcome = { kind: "scored"; overall: number; flags: string[] } | { kind: "skipped"; reason: string };

async function priceReview(db: Db, model: string, usage: ReviewUsage | null): Promise<{ usd: string; rateIds: string[] }> {
  if (!usage) return { usd: "0", rateIds: [] };
  const today = sql`current_date`;
  let total = "0";
  const rateIds: string[] = [];
  for (const [sku, qty] of [
    [`${model}/text_input`, usage.inputTokens],
    [`${model}/text_output`, usage.outputTokens],
  ] as const) {
    const [rate] = await db
      .select()
      .from(priceRates)
      .where(and(eq(priceRates.provider, "openai"), eq(priceRates.sku, sku), lte(priceRates.effectiveFrom, today), or(isNull(priceRates.effectiveTo), gt(priceRates.effectiveTo, today))))
      .orderBy(desc(priceRates.effectiveFrom))
      .limit(1);
    if (!rate || rate.unit !== "1M tokens") {
      console.warn(`No price for openai ${sku}; scoring cost saved at $0`);
      continue;
    }
    const [{ usd }] = await db.execute<{ usd: string }>(sql`SELECT round(${total}::numeric + ${qty}::numeric * ${rate.usdPerUnit}::numeric / 1000000, 6)::text AS usd`).then((r) => r.rows);
    total = usd!;
    rateIds.push(rate.id);
  }
  return { usd: total, rateIds };
}

export async function scoreCall(pool: pg.Pool, reviewer: Reviewer, tenantId: string, callId: string): Promise<ScoreOutcome> {
  // 1. Load everything the review needs.
  const loaded = await withTenant(pool, tenantId, async (db) => {
    const [call] = await db
      .select({ status: calls.status, instructions: contextVersions.instructions, enabledTools: contextVersions.enabledTools })
      .from(calls)
      .leftJoin(contextVersions, eq(contextVersions.id, calls.contextVersionId))
      .where(eq(calls.id, callId));
    if (!call) return null;
    const lines = await db
      .select({ seq: transcriptLines.seq, speaker: transcriptLines.speaker, text: transcriptLines.text, at: transcriptLines.at })
      .from(transcriptLines)
      .where(eq(transcriptLines.callId, callId))
      .orderBy(asc(transcriptLines.seq));
    const tools = await db.select({ seq: toolCalls.seq, status: toolCalls.status }).from(toolCalls).where(eq(toolCalls.callId, callId));
    return { call, lines, tools };
  });
  if (!loaded) return { kind: "skipped", reason: "call not found" };
  if (loaded.call.status === "live" || loaded.call.status === "ringing") return { kind: "skipped", reason: "call still in progress" };
  if (loaded.lines.length === 0) return { kind: "skipped", reason: "no transcript" };

  // 2. AI review (outside any transaction: it can take seconds), then combine with code checks.
  const { output, usage } = await reviewer.review({ contextInstructions: loaded.call.instructions ?? "", lines: loaded.lines });
  const enabled = Array.isArray(loaded.call.enabledTools) && loaded.call.enabledTools.length > 0;
  const result = combine({
    review: output,
    lines: loaded.lines,
    toolCalls: loaded.tools,
    toolsEnabled: enabled,
    contextInstructions: loaded.call.instructions ?? "",
  });

  // 3. Save: one score per call and rubric version (re-running replaces it), topic, summary,
  //    open unanswered questions, the review's own cost, then tell the portal.
  await withTenant(pool, tenantId, async (db) => {
    const cost = await priceReview(db, reviewer.model, usage);
    const values = {
      callId,
      tenantId,
      overall: result.overall,
      criteria: result.criteria,
      flags: result.flags,
      rubricVersion: RUBRIC_VERSION,
      model: reviewer.model,
      reviewCostUsd: cost.usd,
    };
    await db
      .insert(callScores)
      .values(values)
      .onConflictDoUpdate({ target: [callScores.callId, callScores.rubricVersion], set: { ...values, at: sql`now()` } });
    await db.update(calls).set({ topic: result.topic, summary: result.summary }).where(eq(calls.id, callId));
    // Flag the call for a callback when the caller may still need a person. Only calls that are
    // not on the board yet: the owner's own choices are never overridden.
    const hardFail = result.flags.find((f) => f.hardFail);
    const reason = hardFail
      ? `Score flag: ${hardFail.message}`
      : result.unanswered.length
        ? // No transcript words here: the board never shows what was said (it links to the inbox).
          `The agent could not answer ${result.unanswered.length === 1 ? "a question" : `${result.unanswered.length} questions`}`
        : null;
    if (reason) {
      await db
        .update(calls)
        .set({ followUp: "to_call_back", followUpReason: reason, followUpUpdatedAt: sql`now()` })
        .where(and(eq(calls.id, callId), eq(calls.followUp, "none")));
    }
    await db.delete(unansweredQuestions).where(and(eq(unansweredQuestions.callId, callId), eq(unansweredQuestions.status, "open")));
    if (result.unanswered.length) {
      // Each question records what found it, so detectors can be compared (Knowledge plan K2).
      await db
        .insert(unansweredQuestions)
        .values(result.unanswered.map((u) => ({ tenantId, callId, transcriptSeq: u.line, question: u.question, detector: reviewer.model, detectorVersion: RUBRIC_VERSION })));
      await assignTopics(db, tenantId);
    }
    await db.delete(costLines).where(and(eq(costLines.callId, callId), eq(costLines.part, "scoring")));
    if (usage) {
      await db.insert(costLines).values({
        callId,
        tenantId,
        part: "scoring",
        provider: "openai",
        quantities: { input_tokens: usage.inputTokens, output_tokens: usage.outputTokens, model: reviewer.model },
        rateId: cost.rateIds[0] ?? null,
        costUsd: cost.usd,
        basis: "measured",
      });
    }
    await db
      .update(calls)
      .set({ costTotalUsd: sql`(SELECT coalesce(sum(cost_usd), 0) FROM cost_lines WHERE call_id = ${callId})` })
      .where(eq(calls.id, callId));
    const payload: CallNotification = { tenant_id: tenantId, call_id: callId, kind: "score", seq: null };
    await db.execute(sql`SELECT pg_notify(${NOTIFY_CHANNEL}, ${JSON.stringify(payload)})`);
  });
  return { kind: "scored", overall: result.overall, flags: result.flags.map((f) => f.code) };
}
