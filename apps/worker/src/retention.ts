// Retention: delete call content after each business's retention period (default 90 days).
// Deleted: transcript lines, tool inputs and results, unanswered-question text (and topic names made
// from it), summaries and
// callback notes, and the written reasons in scores (a real reviewer may quote the caller).
// Kept: the call row (status, times, masked caller, topic), costs, score numbers and flags,
// ratings, follow-up status, and non-text call events. Plan: transcript-portal.md "Privacy".
import { sql } from "drizzle-orm";
import type pg from "pg";
import { withAdmin } from "@vap/db";

export async function runRetention(pool: pg.Pool): Promise<{ calls: number; lines: number }> {
  return withAdmin(pool, async (db) => {
    const expired = await db.execute<{ id: string }>(sql`
      SELECT c.id FROM calls c JOIN tenants t ON t.id = c.tenant_id
      WHERE c.content_purged_at IS NULL
        AND c.status NOT IN ('ringing', 'live')
        AND coalesce(c.ended_at, c.started_at) < now() - make_interval(days => t.retention_days)`);
    const ids = expired.rows.map((r) => r.id);
    if (ids.length === 0) return { calls: 0, lines: 0 };
    const idList = sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `);

    const lines = await db.execute(sql`DELETE FROM transcript_lines WHERE call_id IN (${idList})`);
    await db.execute(sql`UPDATE tool_calls SET arguments_masked = '{}'::jsonb, result_summary = NULL WHERE call_id IN (${idList})`);
    // Open questions go; resolved ones keep their row (it records which version answered it) without the words.
    await db.execute(sql`DELETE FROM unanswered_questions WHERE call_id IN (${idList}) AND status <> 'resolved'`);
    await db.execute(sql`UPDATE unanswered_questions SET question = '(deleted after the retention period)' WHERE call_id IN (${idList})`);
    // A topic named by a caller's words (not a known kind) loses the words once none of its questions keeps them.
    await db.execute(sql`
      UPDATE knowledge_topics t SET label = '(deleted after the retention period)'
      WHERE t.kind IS NULL AND t.label <> '(deleted after the retention period)'
        AND EXISTS (SELECT 1 FROM unanswered_questions q WHERE q.topic_id = t.id AND q.call_id IN (${idList}))
        AND NOT EXISTS (SELECT 1 FROM unanswered_questions q WHERE q.topic_id = t.id AND q.question <> '(deleted after the retention period)')`);
    await db.execute(sql`
      UPDATE call_scores SET criteria = (
        SELECT coalesce(jsonb_object_agg(key, value - 'reason'), '{}'::jsonb) FROM jsonb_each(criteria)
      ) WHERE call_id IN (${idList})`);
    await db.execute(sql`UPDATE calls SET summary = NULL, follow_up_note = NULL, content_purged_at = now() WHERE id IN (${idList})`);
    return { calls: ids.length, lines: lines.rowCount ?? 0 };
  });
}
