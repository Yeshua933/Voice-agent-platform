// Follow-up board (Option B): calls that need a person, worked from "to call back" to "done".
// The board never returns transcript text; it links to the inbox for that.
import { and, desc, eq, ne, or, sql } from "drizzle-orm";
import { NOTIFY_CHANNEL, schema, withTenant, type CallNotification } from "@vap/db";
import { authPool } from "./auth";
import { pool } from "./db";

const { calls } = schema;

/**
 * The outer query's call ID, written with its table name. Inside a subquery, drizzle renders
 * ${calls.id} as a bare "id", which Postgres resolves to the subquery's own table.
 */
const OUTER_CALL_ID = sql.raw(`"calls"."id"`);

export type FollowUpStatus = "to_call_back" | "in_progress" | "done";

/** Open follow-ups, plus those finished in the last 7 days ("Done this week"). Oldest first. */
/** Open follow-ups (done ones for 7 days). With onlyAssignedTo: just that person's (Staff role). */
export async function listFollowUps(tenantId: string, onlyAssignedTo?: string) {
  return withTenant(pool, tenantId, (db) =>
    db
      .select({
        id: calls.id,
        status: calls.followUp,
        callerMasked: calls.callerMasked,
        startedAt: calls.startedAt,
        topic: calls.topic,
        summary: calls.summary,
        reason: calls.followUpReason,
        note: calls.followUpNote,
        assignedTo: calls.assignedTo,
        updatedAt: calls.followUpUpdatedAt,
        score: sql<number | null>`(SELECT cs.overall FROM call_scores cs WHERE cs.call_id = ${OUTER_CALL_ID} ORDER BY cs.at DESC LIMIT 1)`,
        /** The lowest-rated criterion, as "why it's here" when there is no flag. */
        weakest: sql<string | null>`(SELECT key FROM call_scores s, jsonb_each(s.criteria) AS c(key, value)
                                      WHERE s.call_id = ${OUTER_CALL_ID} ORDER BY (value->>'rating')::int, key LIMIT 1)`,
      })
      .from(calls)
      .where(
        and(
          ne(calls.followUp, "none"),
          or(ne(calls.followUp, "done"), sql`${calls.followUpUpdatedAt} > now() - interval '7 days'`),
          onlyAssignedTo ? eq(calls.assignedTo, onlyAssignedTo) : undefined,
        ),
      )
      .orderBy(calls.startedAt),
  );
}

/** Who a call's follow-up is assigned to (null when nobody). */
export async function callAssignee(tenantId: string, callId: string): Promise<string | null> {
  return withTenant(pool, tenantId, async (db) => {
    const [row] = await db.select({ assignedTo: calls.assignedTo }).from(calls).where(eq(calls.id, callId));
    return row?.assignedTo ?? null;
  });
}

/** Earlier calls from the same caller. Until the privacy notice, only the last 4 digits are stored, so this matches on those. */
export async function earlierCalls(tenantId: string, callId: string) {
  return withTenant(pool, tenantId, async (db) => {
    const [call] = await db.select({ callerMasked: calls.callerMasked, startedAt: calls.startedAt }).from(calls).where(eq(calls.id, callId));
    if (!call?.callerMasked) return [];
    return db
      .select({ id: calls.id, startedAt: calls.startedAt, topic: calls.topic, status: calls.status, followUp: calls.followUp })
      .from(calls)
      .where(and(eq(calls.callerMasked, call.callerMasked), ne(calls.id, callId), sql`${calls.startedAt} < ${call.startedAt}`))
      .orderBy(desc(calls.startedAt))
      .limit(10);
  });
}

export async function updateFollowUp(
  tenantId: string,
  callId: string,
  change: { status?: FollowUpStatus | "none"; note?: string | null; assignedTo?: string | null; reason?: string },
  partner?: string,
) {
  await withTenant(pool, tenantId, async (db) => {
    const fields={status:calls.followUp,assignedTo:calls.assignedTo,hasNote:sql<boolean>`follow_up_note is not null`};
    const [before]=partner?await db.select(fields).from(calls).where(eq(calls.id,callId)).for("update"):[];
    const set: Record<string, unknown> = {};
    if (change.status !== undefined) {
      set.followUp = change.status;
      set.followUpUpdatedAt = sql`now()`;
    }
    if (change.note !== undefined) set.followUpNote = change.note;
    if (change.assignedTo !== undefined) set.assignedTo = change.assignedTo;
    if (change.reason !== undefined) set.followUpReason = change.reason;
    const [after]=await db.update(calls).set(set).where(eq(calls.id, callId)).returning(fields);
    if(partner){
      if(!before||!after) throw new Error("Follow-up no longer exists");
      await db.execute(sql`SET LOCAL ROLE vap_admin`);
      await db.insert(schema.adminAudit).values({adminEmail:partner,subjectTenantId:tenantId,callId,action:change.note!==undefined?"partner_follow_up_note":"partner_follow_up",beforeValue:before,afterValue:after});
    }
    const payload: CallNotification = { tenant_id: tenantId, call_id: callId, kind: "follow_up", seq: null };
    await db.execute(sql`SELECT pg_notify(${NOTIFY_CHANNEL}, ${JSON.stringify(payload)})`);
  });
}

/** People who can be assigned a callback: the business's members (by email). */
export async function assignees(tenantId: string) {
  const rows = await authPool.query<{ email: string; name: string }>(
    `SELECT u."email" AS email, u."name" AS name FROM "member" m JOIN "user" u ON u."id" = m."userId"
      WHERE m."organizationId" = $1 ORDER BY u."email"`,
    [tenantId],
  );
  return rows.rows;
}
