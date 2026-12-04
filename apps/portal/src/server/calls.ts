import { and, asc, desc, eq, gt, ilike, or, sql } from "drizzle-orm";
import { schema, withTenant } from "@vap/db";
import { pool } from "./db";

const { calls, callEvents, callRatings, callScores, contextVersions, costLines, toolCalls, transcriptLines } = schema;

/**
 * The outer query's call ID, written with its table name. Inside a subquery, drizzle renders
 * ${calls.id} as a bare "id", which Postgres resolves to the subquery's own table.
 */
const OUTER_CALL_ID = sql.raw(`"calls"."id"`);

/** Which of these tenants owns the call? Checked inside each tenant's row-level security. */
export async function findCallTenant(callId: string, tenantIds: string[]): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(callId)) return null;
  for (const tenantId of tenantIds) {
    const found = await withTenant(pool, tenantId, (db) =>
      db.select({ id: calls.id }).from(calls).where(eq(calls.id, callId)).limit(1),
    );
    if (found.length > 0) return tenantId;
  }
  return null;
}

export async function linesAfter(tenantId: string, callId: string, afterSeq: number) {
  return withTenant(pool, tenantId, (db) =>
    db
      .select({ seq: transcriptLines.seq, speaker: transcriptLines.speaker, source: transcriptLines.source, text: transcriptLines.text, at: transcriptLines.at })
      .from(transcriptLines)
      .where(and(eq(transcriptLines.callId, callId), gt(transcriptLines.seq, afterSeq)))
      .orderBy(asc(transcriptLines.seq)),
  );
}

export async function callStatus(tenantId: string, callId: string) {
  const [row] = await withTenant(pool, tenantId, (db) =>
    db.select({ status: calls.status, endedAt: calls.endedAt }).from(calls).where(eq(calls.id, callId)),
  );
  return row ?? null;
}

export interface CallFilters {
  /**
   * Built-in views: live = ringing or live now; today = started today in the business's time
   * zone; follow_up = waiting on a person (to call back or in progress); low_score = latest
   * score below 60; all = everything. Other filters apply on top.
   */
  view?: "live" | "today" | "follow_up" | "low_score" | "all";
  status?: "ringing" | "live" | "ended" | "failed" | "abandoned";
  /** YYYY-MM-DD in the business's time zone. */
  from?: string;
  to?: string;
  /** Matches the topic or the caller's last digits. */
  q?: string;
}

/** The call history for one business, newest first. Runs inside that business's row-level security. */
export async function listCalls(tenantId: string, filters: CallFilters) {
  return withTenant(pool, tenantId, async (db) => {
    const tz = sql`(SELECT timezone FROM tenants WHERE id = ${tenantId})`;
    const day = sql`(${calls.startedAt} AT TIME ZONE ${tz})::date`;
    const conditions = [eq(calls.tenantId, tenantId)];
    if (filters.view === "live") conditions.push(sql`${calls.status} IN ('ringing', 'live')`);
    if (filters.view === "today") conditions.push(sql`${day} = (now() AT TIME ZONE ${tz})::date`);
    if (filters.view === "follow_up") conditions.push(sql`${calls.followUp} IN ('to_call_back', 'in_progress')`);
    if (filters.view === "low_score")
      conditions.push(sql`(SELECT cs.overall FROM call_scores cs WHERE cs.call_id = ${OUTER_CALL_ID} ORDER BY cs.at DESC LIMIT 1) < 60`);
    if (filters.status) conditions.push(eq(calls.status, filters.status));
    if (filters.from) conditions.push(sql`${day} >= ${filters.from}::date`);
    if (filters.to) conditions.push(sql`${day} <= ${filters.to}::date`);
    if (filters.q) {
      const like = `%${filters.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
      conditions.push(or(ilike(calls.topic, like), ilike(calls.callerMasked, like))!);
    }
    return db
      .select({
        id: calls.id,
        status: calls.status,
        startedAt: calls.startedAt,
        endedAt: calls.endedAt,
        callerMasked: calls.callerMasked,
        topic: calls.topic,
        followUp: calls.followUp,
        costTotalUsd: calls.costTotalUsd,
        score: sql<number | null>`(SELECT cs.overall FROM call_scores cs WHERE cs.call_id = ${OUTER_CALL_ID} ORDER BY cs.at DESC LIMIT 1)`,
        costBasis: calls.costBasis,
      })
      .from(calls)
      .where(and(...conditions))
      .orderBy(desc(calls.startedAt))
      .limit(200);
  });
}

/** Everything the details pane shows for one call. Never includes transcript text. */
export async function callDetails(tenantId: string, callId: string) {
  return withTenant(pool, tenantId, async (db) => {
    const [call] = await db
      .select({
        id: calls.id,
        status: calls.status,
        startedAt: calls.startedAt,
        endedAt: calls.endedAt,
        callerMasked: calls.callerMasked,
        calledNumber: calls.calledNumber,
        topic: calls.topic,
        summary: calls.summary,
        outcome: calls.outcome,
        followUp: calls.followUp,
        contextVersion: contextVersions.version,
      })
      .from(calls)
      .leftJoin(contextVersions, eq(contextVersions.id, calls.contextVersionId))
      .where(eq(calls.id, callId));
    if (!call) return null;
    const events = await db
      .select({ type: callEvents.type, at: callEvents.at })
      .from(callEvents)
      .where(eq(callEvents.callId, callId))
      .orderBy(asc(callEvents.at));
    const [score] = await db
      .select({
        overall: callScores.overall,
        criteria: callScores.criteria,
        flags: callScores.flags,
        rubricVersion: callScores.rubricVersion,
        model: callScores.model,
        at: callScores.at,
      })
      .from(callScores)
      .where(eq(callScores.callId, callId))
      .orderBy(desc(callScores.at))
      .limit(1);
    return { ...call, events, score: score ?? null };
  });
}

/**
 * What the call has cost so far (platform admin only, gate D3): total, by part, and by
 * transcript line (seq) so each line can show its own cost. Money stays a decimal string.
 */
export async function callCost(tenantId: string, callId: string) {
  return withTenant(pool, tenantId, async (db) => {
    const [call] = await db.select({ total: calls.costTotalUsd, basis: calls.costBasis }).from(calls).where(eq(calls.id, callId));
    const byPart = await db
      .select({ part: costLines.part, basis: costLines.basis, usd: sql<string>`sum(${costLines.costUsd})::text` })
      .from(costLines)
      .where(eq(costLines.callId, callId))
      .groupBy(costLines.part, costLines.basis)
      .orderBy(costLines.part);
    const bySeq = await db
      .select({ seq: costLines.seq, usd: sql<string>`sum(${costLines.costUsd})::text` })
      .from(costLines)
      .where(and(eq(costLines.callId, callId), sql`${costLines.seq} IS NOT NULL`))
      .groupBy(costLines.seq);
    return {
      totalUsd: call?.total ?? "0",
      basis: call?.basis ?? null,
      byPart,
      bySeq: Object.fromEntries(bySeq.map((r) => [r.seq!, r.usd])) as Record<number, string>,
    };
  });
}

export async function myRating(tenantId: string, callId: string, userId: string) {
  const [row] = await withTenant(pool, tenantId, (db) =>
    db
      .select({ thumbsUp: callRatings.thumbsUp, note: callRatings.note, at: callRatings.at })
      .from(callRatings)
      .where(and(eq(callRatings.callId, callId), eq(callRatings.userId, userId))),
  );
  return row ?? null;
}

/** The owner's own rating of the call, used to check the AI score. One per user and call. */
export async function saveRating(tenantId: string, callId: string, userId: string, thumbsUp: boolean, note: string | null) {
  await withTenant(pool, tenantId, (db) =>
    db
      .insert(callRatings)
      .values({ callId, tenantId, userId, thumbsUp, note })
      .onConflictDoUpdate({ target: [callRatings.callId, callRatings.userId], set: { thumbsUp, note, at: sql`now()` } }),
  );
}

/** Tool calls of a call, for the transcript: masked arguments only. */
export async function toolsFor(tenantId: string, callId: string) {
  return withTenant(pool, tenantId, (db) =>
    db
      .select({
        id: toolCalls.id,
        seq: toolCalls.seq,
        name: toolCalls.name,
        arguments: toolCalls.argumentsMasked,
        status: toolCalls.status,
        durationMs: toolCalls.durationMs,
        resultSummary: toolCalls.resultSummary,
        startedAt: toolCalls.startedAt,
      })
      .from(toolCalls)
      .where(eq(toolCalls.callId, callId))
      .orderBy(asc(toolCalls.startedAt)),
  );
}
