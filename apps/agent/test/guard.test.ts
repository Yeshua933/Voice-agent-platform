// Cost guard in the agent (billing plan B0, tested in B14): the longest call and repeated callers.
// The agent runs against the fake OpenAI server with the call length scaled down, so "1 minute"
// lasts under half a second. Needs the local Postgres container (npm run db:up).
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { connectionString, loadConfig } from "@vap/db";
import { resetDatabase } from "@vap/db/setup";
import { loadFixture, scaleFixture, sendIncomingCall, startFakeRealtime, type FakeRealtime } from "@vap/fake-realtime";
import { RepeatCallerLimiter } from "../src/guard.js";

const config = loadConfig();
const database = config.testDatabase;
const SECRET = "whsec_Z3VhcmR0ZXN0Z3VhcmR0ZXN0Z3VhcmQ="; // made up
const FUMIFASTER = "+16895881826";
const agentDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = 3800 + Math.floor(Math.random() * 300);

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
  throw new Error(`Timed out waiting for ${what}\n${agentLog.slice(-600)}`);
}

const callRow = async (id: string) => (await q<{ id: string; status: string }>("SELECT id, status::text FROM calls WHERE openai_call_id = $1", [id]))[0];
const call = (callId: string, from: string) => sendIncomingCall(`http://127.0.0.1:${port}/webhooks/openai`, SECRET, { callId, to: FUMIFASTER, from });

before(async () => {
  await resetDatabase(config, database);
  db = new pg.Client({ connectionString: connectionString(config, "owner", database) });
  await db.connect();
  // Limits before the agent starts (it caches them for 30 s): 1-minute calls, 2 calls per number.
  await db.query(
    `INSERT INTO platform_settings (key, value, updated_by) VALUES ('cost_guard', $1, 'test')
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [JSON.stringify({ dailyBudgetUsd: 5, monthlyBudgetUsd: 50, stopNewCallsAtBudget: false, maxCallMinutes: 1, repeatCallerLimit: 2, repeatCallerWindowMinutes: 10, businessMonthlyAlertUsd: 20 })],
  );
  // A slow call: the fixture stretched so it outlasts the scaled 1-minute limit.
  fake = await startFakeRealtime({ fixture: scaleFixture(loadFixture("qa"), 4) });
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
      // 1 minute → 0.4 s, and a short goodbye before hanging up.
      GUARD_LENGTH_SCALE: String(0.4 / 60),
      GUARD_GOODBYE_MS: "100",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  agent.stdout!.on("data", (d) => (agentLog += d));
  agent.stderr!.on("data", (d) => (agentLog += d));
  await waitFor(async () => fetch(`http://127.0.0.1:${port}/health`).then((r) => r.ok).catch(() => false), "the agent to start");
});

after(async () => {
  agent?.kill();
  await fake?.close();
  await db?.end();
});

describe("cost guard in the agent", () => {
  test("a call that reaches the longest length is told goodbye and hung up", async () => {
    const res = await call("rtc_guard_long", "+15555550111");
    assert.equal(res.status, 200);
    await waitFor(async () => (await callRow("rtc_guard_long"))?.status === "ended", "the long call to end");
    const events = (await q<{ type: string }>("SELECT e.type::text FROM call_events e JOIN calls c ON c.id = e.call_id WHERE c.openai_call_id = 'rtc_guard_long' ORDER BY e.at")).map((e) => e.type);
    assert.ok(events.includes("max_length_reached"), events.join(", "));
    assert.ok(events.includes("hang_up"), events.join(", "));
  });

  test("the same number over the limit is refused, and no call is stored for it", async () => {
    const from = "+15555550222";
    for (const id of ["rtc_guard_rep_1", "rtc_guard_rep_2"]) assert.equal((await call(id, from)).status, 200);
    await waitFor(async () => Boolean(await callRow("rtc_guard_rep_2")), "the second call to be stored");
    await call("rtc_guard_rep_3", from);
    await new Promise((r) => setTimeout(r, 800));
    assert.equal(await callRow("rtc_guard_rep_3"), undefined);
    // The refusal is recorded without the phone number.
    const guard = await q<{ kind: string; detail: string }>("SELECT kind, coalesce(detail::text, '') AS detail FROM guard_events ORDER BY id DESC LIMIT 1");
    assert.ok(guard[0], "a guard event was recorded");
    assert.ok(!JSON.stringify(guard).includes("5555550222"), "no phone number in guard events");
  });
});

describe("repeat caller limiter", () => {
  test("counts each call once within the window, then forgets old calls", () => {
    const limiter = new RepeatCallerLimiter();
    const t0 = 1_000_000;
    assert.equal(limiter.check("+5211", "a", 2, 10, t0).allowed, true);
    assert.equal(limiter.check("+5211", "a", 2, 10, t0 + 1).allowed, true, "the same call ID does not count twice");
    assert.equal(limiter.check("+5211", "b", 2, 10, t0 + 2).allowed, true);
    assert.equal(limiter.check("+5211", "c", 2, 10, t0 + 3).allowed, false);
    assert.equal(limiter.check("+5222", "d", 2, 10, t0 + 4).allowed, true, "another number has its own count");
    assert.equal(limiter.check("+5211", "e", 2, 10, t0 + 11 * 60_000).allowed, true, "older calls fall out of the window");
    assert.equal(limiter.check("+5211", "f", 0, 10, t0).allowed, true, "a limit of 0 is off");
  });
});
