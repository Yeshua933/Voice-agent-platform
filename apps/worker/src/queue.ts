// The scoring queue: a table claimed with FOR UPDATE SKIP LOCKED (no Redis, no extra service).
import { sql } from "drizzle-orm";
import type pg from "pg";
import { SCORE_JOBS_CHANNEL, withAdmin, withTenant } from "@vap/db";

export type Job = {
  id: number;
  call_id: string;
  tenant_id: string;
  attempts: number;
};

export const MAX_ATTEMPTS = 3;

/** Queue a call for scoring (no-op if one is already waiting) and wake the worker. */
export async function enqueue(pool: pg.Pool, tenantId: string, callId: string): Promise<void> {
  await withTenant(pool, tenantId, async (db) => {
    await db.execute(sql`INSERT INTO score_jobs (call_id, tenant_id) VALUES (${callId}, ${tenantId}) ON CONFLICT DO NOTHING`);
    await db.execute(sql`SELECT pg_notify(${SCORE_JOBS_CHANNEL}, '')`);
  });
}

/** Take the next ready job, or null. Jobs left "running" by a crashed worker are taken back after 10 minutes. */
export async function claim(pool: pg.Pool): Promise<Job | null> {
  return withAdmin(pool, async (db) => {
    await db.execute(sql`UPDATE score_jobs SET status = 'queued' WHERE status = 'running' AND run_after < now() - interval '10 minutes'`);
    const res = await db.execute<Job>(sql`
      UPDATE score_jobs SET status = 'running', attempts = attempts + 1, run_after = now()
      WHERE id = (
        SELECT id FROM score_jobs WHERE status = 'queued' AND run_after <= now()
        ORDER BY id FOR UPDATE SKIP LOCKED LIMIT 1
      )
      RETURNING id, call_id, tenant_id, attempts`);
    return res.rows[0] ?? null;
  });
}

export async function finish(pool: pg.Pool, job: Job): Promise<void> {
  await withAdmin(pool, (db) => db.execute(sql`UPDATE score_jobs SET status = 'done', finished_at = now(), last_error = NULL WHERE id = ${job.id}`));
}

/** Retry later (30 s, then 60 s), or give up after MAX_ATTEMPTS. Errors are stored without transcript text. */
export async function fail(pool: pg.Pool, job: Job, error: Error): Promise<void> {
  const message = error.message.slice(0, 300);
  await withAdmin(pool, (db) =>
    job.attempts >= MAX_ATTEMPTS
      ? db.execute(sql`UPDATE score_jobs SET status = 'failed', finished_at = now(), last_error = ${message} WHERE id = ${job.id}`)
      : db.execute(sql`UPDATE score_jobs SET status = 'queued', last_error = ${message}, run_after = now() + make_interval(secs => ${30 * job.attempts}) WHERE id = ${job.id}`),
  );
}
