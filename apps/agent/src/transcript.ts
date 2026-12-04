// Writes what happens during a call: transcript lines (text only), status changes and
// non-text events. Each write commits with a pg_notify so the portal can update live.

import { and, eq, inArray, lt, sql } from "drizzle-orm";
import type pg from "pg";
import { NOTIFY_CHANNEL, SCORE_JOBS_CHANNEL, schema, withAdmin, withTenant, type CallNotification, type Db } from "@vap/db";
import type { ClaimedCall } from "./calls.js";

const { calls, callEvents, transcriptLines } = schema;

async function notify(db: Db, payload: CallNotification): Promise<void> {
  await db.execute(sql`SELECT pg_notify(${NOTIFY_CHANNEL}, ${JSON.stringify(payload)})`);
}

/** Non-text events for debugging. `data` must never hold transcript text or caller details. */
export type CallEventType = "accepted" | "greeting_sent" | "socket_error" | "realtime_error" | "transcription_failed" | "hang_up" | "max_length_reached";

export async function addCallEvent(
  pool: pg.Pool,
  call: ClaimedCall,
  type: CallEventType,
  data: Record<string, string | number | boolean | null> = {},
): Promise<void> {
  await withTenant(pool, call.tenantId, (db) =>
    db.insert(callEvents).values({ callId: call.callId, tenantId: call.tenantId, type, data }),
  );
}

/**
 * Append one line. seq is the next number for this call, in arrival order. Callers write one
 * call's lines one at a time (CallSession's queue), so two lines never race for the same seq.
 */
export async function addTranscriptLine(
  pool: pg.Pool,
  call: ClaimedCall,
  line: { speaker: "caller" | "agent"; text: string },
): Promise<number> {
  return withTenant(pool, call.tenantId, async (db) => {
    const [row] = await db
      .insert(transcriptLines)
      .values({
        callId: call.callId,
        tenantId: call.tenantId,
        seq: sql`(SELECT coalesce(max(seq), 0) + 1 FROM transcript_lines WHERE call_id = ${call.callId})`,
        speaker: line.speaker,
        source: line.speaker === "caller" ? "transcription" : "agent",
        text: line.text,
      })
      .returning({ seq: transcriptLines.seq });
    await notify(db, { tenant_id: call.tenantId, call_id: call.callId, kind: "line", seq: row!.seq });
    return row!.seq;
  });
}

export async function setCallStatus(pool: pg.Pool, call: ClaimedCall, status: "live" | "ended" | "failed"): Promise<void> {
  await withTenant(pool, call.tenantId, async (db) => {
    await db
      .update(calls)
      .set({ status, ...(status === "live" ? {} : { endedAt: sql`coalesce(${calls.endedAt}, now())` }) })
      .where(eq(calls.id, call.callId));
    await notify(db, { tenant_id: call.tenantId, call_id: call.callId, kind: "status", seq: null });
  });
}

/**
 * Mark calls that are still ringing or live long after they started as abandoned
 * (the agent restarted or lost the socket without seeing the end). Runs across tenants.
 */
export async function sweepAbandonedCalls(pool: pg.Pool, maxAgeMinutes: number): Promise<number> {
  return withAdmin(pool, async (db) => {
    const swept = await db
      .update(calls)
      .set({ status: "abandoned", endedAt: sql`now()` })
      .where(
        and(
          inArray(calls.status, ["ringing", "live"]),
          lt(calls.startedAt, sql`now() - make_interval(mins => ${maxAgeMinutes})`),
        ),
      )
      .returning({ id: calls.id, tenantId: calls.tenantId });
    for (const call of swept) {
      await notify(db, { tenant_id: call.tenantId, call_id: call.id, kind: "status", seq: null });
    }
    return swept.length;
  });
}

/** Queue the ended call for after-call scoring (apps/worker) and wake the worker. */
export async function queueScoring(pool: pg.Pool, call: ClaimedCall): Promise<void> {
  await withTenant(pool, call.tenantId, async (db) => {
    await db.execute(sql`INSERT INTO score_jobs (call_id, tenant_id) VALUES (${call.callId}, ${call.tenantId}) ON CONFLICT DO NOTHING`);
    await db.execute(sql`SELECT pg_notify(${SCORE_JOBS_CHANNEL}, '')`);
  });
}
