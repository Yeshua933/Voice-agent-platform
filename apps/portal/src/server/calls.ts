import { and, asc, desc, eq, gt, inArray } from "drizzle-orm";
import { schema, withTenant } from "@vap/db";
import { pool } from "./db";

const { calls, transcriptLines } = schema;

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

/** Recent calls across the user's businesses (spike: a plain list; I7 builds the real one). */
export async function recentCalls(tenantIds: string[]) {
  const all = [];
  for (const tenantId of tenantIds) {
    const rows = await withTenant(pool, tenantId, (db) =>
      db
        .select({ id: calls.id, tenantId: calls.tenantId, status: calls.status, startedAt: calls.startedAt, callerMasked: calls.callerMasked })
        .from(calls)
        .where(inArray(calls.tenantId, [tenantId]))
        .orderBy(desc(calls.startedAt))
        .limit(20),
    );
    all.push(...rows);
  }
  return all.sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime()).slice(0, 20);
}
