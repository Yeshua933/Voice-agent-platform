// The durable call record. Replaces the in-memory CallRegistry: the unique
// calls.openai_call_id decides which webhook delivery gets to accept a call.

import { and, eq, sql } from "drizzle-orm";
import type pg from "pg";
import { findTenantByNumber, schema, withTenant } from "@vap/db";
import type { BusinessProfile } from "@vap/context";

const { calls, contextVersions } = schema;

export interface ClaimedCall {
  callId: string;
  tenantId: string;
  contextVersionId: string;
  instructions: string;
  profile: BusinessProfile;
}

export type ClaimResult =
  | { kind: "claimed"; call: ClaimedCall }
  | { kind: "duplicate" }
  | { kind: "unknown_number" }
  | { kind: "no_published_context"; tenantId: string };

/**
 * Record the incoming call and claim the right to accept it.
 * - First delivery: inserts the call row (status ringing) and returns the context to use.
 * - Repeated delivery while ringing or after acceptance: "duplicate", nothing to do.
 * - Repeated delivery after a failed accept: claims it again so the accept is retried.
 */
export async function claimCall(
  pool: pg.Pool,
  input: { openaiCallId: string; calledNumber: string; callerMasked: string | null },
): Promise<ClaimResult> {
  const tenantId = await findTenantByNumber(pool, input.calledNumber);
  if (!tenantId) return { kind: "unknown_number" };

  return withTenant(pool, tenantId, async (db) => {
    const [context] = await db
      .select()
      .from(contextVersions)
      .where(eq(contextVersions.status, "published"))
      .limit(1);
    if (!context) return { kind: "no_published_context", tenantId } as const;

    const inserted = await db
      .insert(calls)
      .values({
        tenantId,
        openaiCallId: input.openaiCallId,
        calledNumber: input.calledNumber,
        callerMasked: input.callerMasked,
        contextVersionId: context.id,
        status: "ringing",
      })
      .onConflictDoNothing({ target: calls.openaiCallId })
      .returning({ id: calls.id, contextVersionId: calls.contextVersionId });

    let row = inserted[0];
    if (!row) {
      // Already recorded. Retry only if the earlier accept failed; keep its context version.
      const retried = await db
        .update(calls)
        .set({ status: "ringing" })
        .where(and(eq(calls.openaiCallId, input.openaiCallId), eq(calls.status, "failed")))
        .returning({ id: calls.id, contextVersionId: calls.contextVersionId });
      row = retried[0];
      if (!row) return { kind: "duplicate" } as const;
    }

    const version =
      row.contextVersionId === context.id
        ? context
        : (await db.select().from(contextVersions).where(eq(contextVersions.id, row.contextVersionId!)))[0]!;
    return {
      kind: "claimed",
      call: {
        callId: row.id,
        tenantId,
        contextVersionId: version.id,
        instructions: version.instructions,
        profile: version.profile as BusinessProfile,
      },
    } as const;
  });
}

export async function markCall(pool: pg.Pool, call: ClaimedCall, status: "live" | "failed"): Promise<void> {
  await withTenant(pool, call.tenantId, (db) =>
    db
      .update(calls)
      .set({ status, ...(status === "failed" ? { endedAt: sql`now()` } : {}) })
      .where(eq(calls.id, call.callId)),
  );
}
