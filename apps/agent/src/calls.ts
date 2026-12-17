// The durable call record. Replaces the in-memory CallRegistry: the unique
// calls.openai_call_id decides which webhook delivery gets to accept a call.

import { and, eq, sql } from "drizzle-orm";
import type pg from "pg";
import { NOTIFY_CHANNEL, findTenantByNumber, onboardingAllowsCall, schema, withTenant, type CallNotification } from "@vap/db";
import type { BusinessProfile } from "@vap/context";

const { calls, contextVersions } = schema;

export interface ClaimedCall {
  callId: string;
  /** Tools turned on in the call's context version (names from TOOL_CATALOG). */
  enabledTools: string[];
  tenantId: string;
  contextVersionId: string;
  instructions: string;
  profile: BusinessProfile;
}

export type ClaimResult =
  | { kind: "claimed"; call: ClaimedCall }
  | { kind: "duplicate" }
  | { kind: "unknown_number" }
  | { kind: "setup_restricted" }
  | { kind: "no_published_context"; tenantId: string };

/**
 * Record the incoming call and claim the right to accept it.
 * - First delivery: inserts the call row (status ringing) and returns the context to use.
 * - Repeated delivery while ringing or after acceptance: "duplicate", nothing to do.
 * - Repeated delivery after a failed accept: claims it again so the accept is retried.
 */
export async function claimCall(
  pool: pg.Pool,
  input: { openaiCallId: string; calledNumber: string; callerMasked: string | null; caller: string | null },
): Promise<ClaimResult> {
  const tenantId = await findTenantByNumber(pool, input.calledNumber);
  if (!tenantId) return { kind: "unknown_number" };
  if (!(await onboardingAllowsCall(pool, tenantId, input.caller))) return { kind: "setup_restricted" };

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
    // Tell listeners (the portal's call list) that a call is ringing.
    const payload: CallNotification = { tenant_id: tenantId, call_id: row.id, kind: "status", seq: null };
    await db.execute(sql`SELECT pg_notify(${NOTIFY_CHANNEL}, ${JSON.stringify(payload)})`);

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
        enabledTools: Array.isArray(version.enabledTools) ? (version.enabledTools as string[]) : [],
        instructions: version.instructions,
        profile: version.profile as BusinessProfile,
      },
    } as const;
  });
}
