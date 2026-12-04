// Admin console developer tools (P10): the scoring queue, events for a call, the configuration
// (secrets masked) and a replay of a fake call. Cross-business reads run as vap_admin; the server
// functions in fns.ts check the platform permission first. Nothing here returns transcript text.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import { sql } from "drizzle-orm";
import { SCORE_JOBS_CHANNEL, withAdmin } from "@vap/db";
import { pool } from "./db";

export async function jobs(status?: string) {
  return withAdmin(pool, async (db) => {
    const counts = await db.execute<{ status: string; n: number }>(sql`SELECT status::text, count(*)::int AS n FROM score_jobs GROUP BY 1`);
    const rows = await db.execute<{ id: number; status: string; attempts: number; last_error: string | null; run_after: Date; created_at: Date; finished_at: Date | null; call_id: string; tenant_id: string; tenant_name: string; caller: string | null }>(sql`
      SELECT j.id, j.status::text, j.attempts, j.last_error, j.run_after, j.created_at, j.finished_at, j.call_id, j.tenant_id, t.name AS tenant_name, c.caller_masked AS caller
        FROM score_jobs j JOIN tenants t ON t.id = j.tenant_id JOIN calls c ON c.id = j.call_id
       WHERE (${status ?? null}::text IS NULL OR j.status::text = ${status ?? null})
       ORDER BY j.id DESC LIMIT 200`);
    const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);
    return {
      counts: Object.fromEntries(counts.rows.map((r) => [r.status, r.n])) as Record<string, number>,
      // bigint arrives as text from pg; the page and retry need a number.
      rows: rows.rows.map((r) => ({ ...r, id: Number(r.id), run_after: iso(r.run_after)!, created_at: iso(r.created_at)!, finished_at: iso(r.finished_at) })),
    };
  });
}

/** Put a failed job back in the queue and wake the worker. */
export async function retryJob(id: number): Promise<{ tenantId: string } | null> {
  return withAdmin(pool, async (db) => {
    const res = await db.execute<{ tenant_id: string }>(
      sql`UPDATE score_jobs SET status = 'queued', run_after = now(), last_error = NULL, finished_at = NULL WHERE id = ${id} AND status = 'failed' RETURNING tenant_id`,
    );
    if (!res.rows[0]) return null;
    await db.execute(sql`SELECT pg_notify(${SCORE_JOBS_CHANNEL}, '')`);
    return { tenantId: res.rows[0].tenant_id };
  });
}

/** The latest calls on the platform, to pick one for its events. */
export async function recentCalls() {
  return withAdmin(pool, async (db) => {
    const res = await db.execute<{ id: string; openai_call_id: string; status: string; started_at: Date; tenant_name: string; caller: string | null }>(sql`
      SELECT c.id, c.openai_call_id, c.status::text, c.started_at, t.name AS tenant_name, c.caller_masked AS caller
        FROM calls c JOIN tenants t ON t.id = c.tenant_id ORDER BY c.started_at DESC LIMIT 25`);
    return res.rows.map((r) => ({ ...r, started_at: new Date(r.started_at).toISOString() }));
  });
}

/**
 * Everything the live updates are built from, for one call: its events (no raw payloads),
 * when each transcript line was saved (seq and speaker only, never the text), tool calls and
 * cost lines. Used to debug "the inbox did not update".
 */
export async function callTimeline(callId: string) {
  return withAdmin(pool, async (db) => {
    const [call] = (
      await db.execute<{ id: string; openai_call_id: string; status: string; tenant_id: string; started_at: Date; ended_at: Date | null; context_version_id: string | null }>(
        sql`SELECT id, openai_call_id, status::text, tenant_id, started_at, ended_at, context_version_id FROM calls WHERE id = ${callId}`,
      )
    ).rows;
    if (!call) return null;
    const rows = await db.execute<{ kind: string; label: string; detail: string | null; at: Date }>(sql`
      SELECT 'event' AS kind, type AS label, NULLIF(data::text, '{}') AS detail, at FROM call_events WHERE call_id = ${callId}
      UNION ALL SELECT 'line', 'line ' || seq || ' · ' || speaker::text, source, at FROM transcript_lines WHERE call_id = ${callId}
      UNION ALL SELECT 'tool', name || ' · ' || status::text, NULL, started_at FROM tool_calls WHERE call_id = ${callId}
      UNION ALL SELECT 'cost', part::text || ' · ' || basis::text, cost_usd::text, at FROM cost_lines WHERE call_id = ${callId}
      UNION ALL SELECT 'score', 'score ' || overall, model, at FROM call_scores WHERE call_id = ${callId}
      ORDER BY at, kind`);
    return {
      call: { ...call, started_at: new Date(call.started_at).toISOString(), ended_at: call.ended_at ? new Date(call.ended_at).toISOString() : null },
      timeline: rows.rows.map((r) => ({ ...r, at: new Date(r.at).toISOString() })),
    };
  });
}

const SECRET = /KEY|SECRET|PASSWORD|TOKEN/i;
/** Settings the platform reads, in .env.example order; values of secrets are never returned. */
const SETTINGS = [
  ["OPENAI_REALTIME_MODEL", "gpt-realtime"],
  ["OPENAI_TRANSCRIBE_MODEL", "gpt-realtime-whisper"],
  ["SCORING_REVIEWER", "fake"],
  ["SCORING_MODEL", "—"],
  ["OPENAI_API_KEY", null],
  ["OPENAI_WEBHOOK_SECRET", null],
  ["PHONE_RATE_SKU", null],
  ["CALL_ABANDON_AFTER_MINUTES", "120"],
  ["PORT", "3100"],
  ["AGENT_URL", null],
  ["PORTAL_URL", null],
  ["PORTAL_PORT", null],
  ["PLATFORM_ADMIN_EMAILS", null],
  ["BETTER_AUTH_SECRET", null],
  ["POSTGRES_DB", null],
  ["POSTGRES_PORT", null],
  ["POSTGRES_USER", null],
  ["POSTGRES_PASSWORD", null],
  ["POSTGRES_RUNTIME_USER", null],
  ["POSTGRES_RUNTIME_PASSWORD", null],
] as const;

export async function configView() {
  const settings = SETTINGS.map(([name, fallback]) => {
    const value = process.env[name];
    const secret = SECRET.test(name);
    return { name, set: Boolean(value), secret, value: secret ? (value ? `set (${value.length} characters)` : null) : (value ?? null), fallback };
  });
  let pkg: { dependencies: Record<string, string> } = { dependencies: {} };
  try {
    pkg = JSON.parse(readFileSync(path.resolve(process.cwd(), "package.json"), "utf8"));
  } catch {
    // Production builds may run from elsewhere; versions then show "—".
  }
  const versions = {
    node: process.version,
    ...Object.fromEntries(["@tanstack/react-start", "@tanstack/react-router", "react", "better-auth", "drizzle-orm", "radix-ui"].map((d) => [d, pkg.dependencies[d] ?? "—"])),
  };
  const migrations = await withAdmin(pool, async (db) => {
    try {
      const res = await db.execute<{ n: number; last: string }>(sql`SELECT count(*)::int AS n, max(created_at)::text AS last FROM drizzle.__drizzle_migrations`);
      return { applied: res.rows[0]?.n ?? 0, lastAt: res.rows[0]?.last ? new Date(Number(res.rows[0].last)).toISOString() : null };
    } catch {
      return { applied: null, lastAt: null };
    }
  });
  return { environment: import.meta.env.DEV ? "development" : "production", settings, versions, migrations };
}

// ---- Replay: a fake call through a private agent process and the fake OpenAI server.

/** Replay only runs where it can do no harm: development, or when REPLAY_ENABLED=true. */
export function replayAvailable() {
  return import.meta.env.DEV || process.env.REPLAY_ENABLED === "true";
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.listen(0, "127.0.0.1", () => {
      const port = (s.address() as { port: number }).port;
      s.close(() => resolve(port));
    });
    s.on("error", reject);
  });
}

async function waitFor(check: () => Promise<boolean>, what: string, ms = 20_000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

/**
 * Starts the fake OpenAI server and a separate agent process pointed at it (never the real
 * OpenAI), sends one signed incoming-call webhook for the business's number, waits for the call
 * to end, then stops both. The call is saved like a real one, so it shows in that business's
 * inbox and gets scored. Costs nothing.
 */
export async function replay(fixture: string, calledNumber: string) {
  const fake = await import("@vap/fake-realtime");
  if (!fake.fixtureNames().includes(fixture)) throw new Error("Unknown fixture");
  const server = await fake.startFakeRealtime({ fixture: fake.scaleFixture(fake.loadFixture(fixture), 0.3) });
  const port = await freePort();
  const secret = `whsec_${randomBytes(24).toString("base64")}`;
  const agentDir = path.resolve(process.cwd(), "../agent");
  let log = "";
  const agent = spawn(process.execPath, ["--env-file-if-exists=../../.env", "--import", "tsx", "src/server.ts"], {
    cwd: agentDir,
    env: {
      ...process.env,
      PORT: String(port),
      OPENAI_API_KEY: "sk-replay-not-real",
      OPENAI_WEBHOOK_SECRET: secret,
      OPENAI_API_BASE: server.apiBase,
      OPENAI_REALTIME_URL: server.realtimeUrl,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  agent.stdout?.on("data", (d) => (log += d));
  agent.stderr?.on("data", (d) => (log += d));
  const openaiCallId = `rtc_replay_${Date.now()}`;
  try {
    await waitFor(() => fetch(`http://127.0.0.1:${port}/health`).then((r) => r.ok).catch(() => false), "the replay agent to start");
    const sent = await fake.sendIncomingCall(`http://127.0.0.1:${port}/webhooks/openai`, secret, { callId: openaiCallId, to: calledNumber, from: "+15555550199" });
    if (sent.status !== 200) throw new Error(`The agent answered ${sent.status}: ${sent.text.slice(0, 200)}`);
    await server.finished(openaiCallId);
    const row = async () =>
      (await withAdmin(pool, (db) => db.execute<{ id: string; status: string }>(sql`SELECT id, status::text FROM calls WHERE openai_call_id = ${openaiCallId}`))).rows[0];
    await waitFor(async () => (await row())?.status === "ended", "the call to end");
    return { callId: (await row())!.id, openaiCallId };
  } catch (error) {
    throw new Error(`${(error as Error).message}${log ? ` — agent log: ${log.slice(-400)}` : ""}`);
  } finally {
    agent.kill();
    await server.close();
  }
}
