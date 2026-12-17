// Whole calls through the real agent: the agent runs as a child process against the fake
// OpenAI Realtime server (packages/fake-realtime) and a fresh test database. Each fixture is
// played for its own call ID. Needs the local Postgres container (npm run db:up).
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { connectionString, createPool, loadConfig, type CallNotification } from "@vap/db";
import { resetDatabase } from "@vap/db/setup";
import { loadFixture, scaleFixture, sendIncomingCall, startFakeRealtime, type FakeRealtime } from "@vap/fake-realtime";
import { sweepAbandonedCalls } from "../src/transcript.js";

const config = loadConfig();
const database = config.testDatabase;
const SECRET = "whsec_ZmFrZXNlY3JldGZha2VzZWNyZXQ="; // made up
const FUMIFASTER = "+16895881826";
const DEMO = "+15555550100";
const agentDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = 3400 + Math.floor(Math.random() * 400);

const fixtures: Record<string, string> = {
  rtc_replay_qa: "qa",
  rtc_replay_tool: "tool-call",
  rtc_replay_hangup: "hangup-mid-answer",
  rtc_replay_retry: "qa",
};
/** Calls whose accept the fake OpenAI answers with HTTP 500. */
const failAccept = new Set<string>();
/** Every call notification (LISTEN call_events) during the tests. */
const notifications: CallNotification[] = [];

let fake: FakeRealtime;
let agent: ChildProcess;
let agentLog = "";
let db: pg.Client;

const q = async <T extends pg.QueryResultRow>(text: string, values: unknown[] = []) => (await db.query<T>(text, values)).rows;

async function waitFor(check: () => Promise<boolean>, what: string, ms = 15000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

async function call(callId: string, to: string, from = "+15555550123") {
  return sendIncomingCall(`http://127.0.0.1:${port}/webhooks/openai`, SECRET, { callId, to, from });
}

async function callRow(openaiCallId: string) {
  return (await q<{ id: string; status: string; tenant_id: string; caller_masked: string; cost_total_usd: string; version: number }>(
    `SELECT c.id, c.status, c.tenant_id, c.caller_masked, c.cost_total_usd::text, v.version
       FROM calls c LEFT JOIN context_versions v ON v.id = c.context_version_id WHERE c.openai_call_id = $1`,
    [openaiCallId],
  ))[0];
}

const ended = (openaiCallId: string) => waitFor(async () => (await callRow(openaiCallId))?.status === "ended", `${openaiCallId} to end`);

before(async () => {
  await resetDatabase(config, database);
  db = new pg.Client({ connectionString: connectionString(config, "owner", database) });
  await db.connect();
  db.on("notification", (msg) => notifications.push(JSON.parse(msg.payload ?? "{}") as CallNotification));
  await db.query("LISTEN call_events");
  // The Demo business gets the test tool, so the tool-call fixture can run against it.
  await db.query(`UPDATE context_versions SET enabled_tools = '["test_lookup"]' WHERE tenant_id = 'demo' AND status = 'published'`);

  fake = await startFakeRealtime({
    fixture: loadFixture("qa"),
    fixtureFor: (callId) => (fixtures[callId] ? scaleFixture(loadFixture(fixtures[callId]!), 0.05) : undefined),
    acceptStatus: (callId) => (failAccept.has(callId) ? 500 : 200),
  });
  agent = spawn(process.execPath, ["--import", "tsx", "src/server.ts"], {
    cwd: agentDir,
    env: {
      ...process.env,
      PORT: String(port),
      OPENAI_API_KEY: "sk-test-not-real",
      OPENAI_WEBHOOK_SECRET: SECRET,
      OPENAI_API_BASE: fake.apiBase,
      OPENAI_REALTIME_URL: fake.realtimeUrl,
      POSTGRES_DB: database,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  agent.stdout!.on("data", (d) => (agentLog += d));
  agent.stderr!.on("data", (d) => (agentLog += d));
  await waitFor(async () => (await fetch(`http://127.0.0.1:${port}/health`).then((r) => r.ok).catch(() => false)), "the agent to start");
});

after(async () => {
  agent?.kill();
  await fake?.close();
  await db?.end();
});

describe("whole calls through the agent (fake OpenAI)", () => {
  test("qa: one call, lines in order, cost, events, scoring queued", async () => {
    const res = await call("rtc_replay_qa", FUMIFASTER);
    assert.equal(res.status, 200);
    await fake.finished("rtc_replay_qa");
    await ended("rtc_replay_qa");

    const row = (await callRow("rtc_replay_qa"))!;
    assert.equal(row.tenant_id, "fumifaster");
    assert.equal(row.version, 1);
    assert.equal(row.caller_masked, "••••0123");

    const lines = await q<{ seq: number; speaker: string; source: string; text: string }>(
      `SELECT seq, speaker, source, text FROM transcript_lines WHERE call_id = $1 ORDER BY seq`,
      [row.id],
    );
    assert.deepEqual(lines.map((l) => l.speaker), ["agent", "caller", "agent", "caller", "agent"]);
    assert.deepEqual(lines.map((l) => l.seq), [1, 2, 3, 4, 5]);
    assert.ok(lines.filter((l) => l.speaker === "caller").every((l) => l.source === "transcription"));

    // Hand calculation: turns 0.012760 + speech-to-text 0.001020 + phone, 1 started minute on each
    // leg of the TwiML Bin route: into the local number 0.008500 + SIP leg to OpenAI 0.004000.
    assert.equal(row.cost_total_usd, "0.026280");

    const events = await q<{ type: string }>(`SELECT type FROM call_events WHERE call_id = $1 ORDER BY id`, [row.id]);
    assert.deepEqual(events.map((e) => e.type), ["accepted", "greeting_sent", "hang_up"]);
    // The agent marks the call ended, then queues scoring: wait for the job rather than racing it.
    await waitFor(async () => (await q(`SELECT 1 FROM score_jobs WHERE call_id = $1`, [row.id])).length > 0, "the scoring job");
    const jobs = await q<{ status: string }>(`SELECT status FROM score_jobs WHERE call_id = $1`, [row.id]);
    assert.deepEqual(jobs.map((j) => j.status), ["queued"]);

    // One NOTIFY per saved line, in seq order (I4), plus status changes (ringing, live, ended).
    const forCall = notifications.filter((n) => n.call_id === row.id);
    assert.deepEqual(forCall.filter((n) => n.kind === "line").map((n) => n.seq), [1, 2, 3, 4, 5]);
    assert.ok(forCall.filter((n) => n.kind === "status").length >= 3);
    assert.ok(forCall.every((n) => n.tenant_id === "fumifaster"), "notifications carry the tenant");
    assert.ok(forCall.some((n) => n.kind === "cost"), "cost changes are notified too");

    const accept = fake.requests.find((r) => r.url.endsWith("/rtc_replay_qa/accept"));
    assert.ok(String(accept?.body?.instructions).includes("Fumifaster"), "accepted with the business's instructions");
  });

  test("the same webhook again adds no call and no second accept", async () => {
    const res = await call("rtc_replay_qa", FUMIFASTER);
    assert.equal(res.status, 200);
    const rows = await q(`SELECT 1 FROM calls WHERE openai_call_id = 'rtc_replay_qa'`);
    assert.equal(rows.length, 1);
    assert.equal(fake.requests.filter((r) => r.url.endsWith("/rtc_replay_qa/accept")).length, 1);
  });

  test("a failed accept marks the call failed, and the next delivery retries it (same row)", async () => {
    failAccept.add("rtc_replay_retry");
    const first = await call("rtc_replay_retry", FUMIFASTER);
    assert.equal(first.status, 502);
    const failed = (await callRow("rtc_replay_retry"))!;
    assert.equal(failed.status, "failed");

    failAccept.delete("rtc_replay_retry");
    const second = await call("rtc_replay_retry", FUMIFASTER);
    assert.equal(second.status, 200);
    await fake.finished("rtc_replay_retry");
    await ended("rtc_replay_retry");
    const rows = await q<{ id: string }>(`SELECT id FROM calls WHERE openai_call_id = 'rtc_replay_retry'`);
    assert.deepEqual(rows.map((r) => r.id), [failed.id], "the same call row was retried");
    assert.equal(fake.requests.filter((r) => r.url.endsWith("/rtc_replay_retry/accept")).length, 2);
    assert.equal((await q(`SELECT 1 FROM transcript_lines WHERE call_id = $1`, [failed.id])).length, 5);
  });

  test("the sweeper marks only calls stuck as live too long as abandoned", async () => {
    await db.query(`
      INSERT INTO calls (tenant_id, openai_call_id, status, called_number, started_at)
      VALUES ('demo', 'rtc_stuck_old', 'live', '+15555550100', now() - interval '3 hours'),
             ('demo', 'rtc_stuck_recent', 'live', '+15555550100', now())`);
    const pool = createPool(connectionString(config, "runtime", database));
    try {
      assert.equal(await sweepAbandonedCalls(pool, 120), 1);
    } finally {
      await pool.end();
    }
    const rows = await q<{ openai_call_id: string; status: string }>(
      `SELECT openai_call_id, status FROM calls WHERE openai_call_id LIKE 'rtc_stuck_%' ORDER BY openai_call_id`,
    );
    assert.deepEqual(rows.map((r) => [r.openai_call_id, r.status]), [
      ["rtc_stuck_old", "abandoned"],
      ["rtc_stuck_recent", "live"],
    ]);
    await db.query(`DELETE FROM calls WHERE openai_call_id LIKE 'rtc_stuck_%'`);
  });

  test("a published setup business refuses an unapproved caller before recording or accepting", async () => {
    await q("INSERT INTO onboarding (subject_tenant_id, stage, created_by) VALUES ('demo', 'setup', 'test')");
    try {
      const res = await call("rtc_setup_blocked", DEMO, "+15555550951");
      assert.equal(res.status, 200);
      assert.ok(fake.requests.some((r) => r.url.endsWith("/rtc_setup_blocked/reject")));
      assert.equal(await callRow("rtc_setup_blocked"), undefined);
    } finally {
      await q("DELETE FROM onboarding WHERE subject_tenant_id = 'demo'");
    }
  });

  test("an unknown number is rejected and recorded nowhere", async () => {
    const res = await call("rtc_replay_unknown", "+15555550999");
    assert.equal(res.status, 200);
    assert.ok(fake.requests.some((r) => r.url.endsWith("/rtc_replay_unknown/reject")));
    assert.equal((await q(`SELECT 1 FROM calls WHERE openai_call_id = 'rtc_replay_unknown'`)).length, 0);
  });

  test("tool-call: tool logged with masked arguments, result sent back, disabled tool refused", async () => {
    await call("rtc_replay_tool", DEMO, "+15555550188");
    await fake.finished("rtc_replay_tool");
    await ended("rtc_replay_tool");
    const row = (await callRow("rtc_replay_tool"))!;
    assert.equal(row.tenant_id, "demo");

    const tools = await q<{ name: string; status: string; arguments_masked: Record<string, string>; result_summary: string }>(
      `SELECT name, status, arguments_masked, result_summary FROM tool_calls WHERE call_id = $1 ORDER BY started_at`,
      [row.id],
    );
    assert.deepEqual(tools.map((t) => [t.name, t.status]), [
      ["test_lookup", "ok"],
      ["save_service_request", "error"],
    ]);
    assert.equal(tools[0]!.arguments_masked.phone, "••••4567");
    assert.equal(tools[1]!.arguments_masked.email, "•••@example.test");
    assert.match(tools[1]!.result_summary, /refused/);

    const outputs = fake.sideband.filter((m) => m.call_id === "rtc_replay_tool" && (m.item as { type?: string })?.type === "function_call_output");
    assert.equal(outputs.length, 2);
    assert.match(String((outputs[0]!.item as { output: string }).output), /"ok":true/);
    assert.match(String((outputs[1]!.item as { output: string }).output), /no está disponible/);
  });

  test("hangup-mid-answer: only completed lines are saved and the call ends", async () => {
    await call("rtc_replay_hangup", FUMIFASTER);
    await fake.finished("rtc_replay_hangup");
    await ended("rtc_replay_hangup");
    const row = (await callRow("rtc_replay_hangup"))!;
    const lines = await q<{ speaker: string; text: string }>(`SELECT speaker, text FROM transcript_lines WHERE call_id = $1 ORDER BY seq`, [row.id]);
    assert.deepEqual(lines.map((l) => l.speaker), ["agent", "caller"]);
    assert.ok(!lines.some((l) => l.text.includes("cobertura")), "the unfinished answer is not saved");
  });

  test("no transcript text or unmasked caller number in the agent's logs", async () => {
    const said = await q<{ text: string }>(`SELECT text FROM transcript_lines`);
    assert.ok(said.length >= 9);
    for (const { text } of said) assert.ok(!agentLog.includes(text), `log contains: ${text}`);
    assert.ok(!agentLog.includes("998 123 4567"));
  });
});
