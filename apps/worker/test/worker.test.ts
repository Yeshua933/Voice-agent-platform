// The worker's jobs against a fresh test database (I11, I13, I17): scoring with the fake
// reviewer, flagging follow-ups, re-runs, and retention. Needs the local Postgres container.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import pg from "pg";
import { connectionString, createPool, loadConfig } from "@vap/db";
import { resetDatabase } from "@vap/db/setup";
import { FakeReviewer } from "@vap/scoring";
import { claim, enqueue, finish } from "../src/queue.js";
import { runRetention } from "../src/retention.js";
import { scoreCall } from "../src/score-call.js";

const config = loadConfig();
const database = config.testDatabase;
let db: pg.Client;
let pool: pg.Pool;
const reviewer = new FakeReviewer();

const q = async <T extends pg.QueryResultRow>(text: string, values: unknown[] = []) => (await db.query<T>(text, values)).rows;

/** An ended Fumifaster call with the given lines, one second apart. Returns its ID. */
async function plantCall(openaiCallId: string, lines: Array<["agent" | "caller", string]>, opts: { endedDaysAgo?: number } = {}) {
  const days = opts.endedDaysAgo ?? 0;
  const [{ id }] = await q<{ id: string }>(
    `INSERT INTO calls (tenant_id, openai_call_id, status, called_number, caller_masked, context_version_id, started_at, ended_at, cost_total_usd, cost_basis)
     SELECT 'fumifaster', $1, 'ended', '+16895881826', '••••0123', id,
            now() - make_interval(days => $2::int, mins => 3), now() - make_interval(days => $2::int), 0.0123, 'measured'
       FROM context_versions WHERE tenant_id = 'fumifaster' AND status = 'published'
     RETURNING id`,
    [openaiCallId, days],
  );
  // The total is always the sum of the call's cost lines (the scoring job recomputes it).
  await db.query(
    `INSERT INTO cost_lines (call_id, tenant_id, seq, part, provider, quantities, cost_usd, basis) VALUES ($1, 'fumifaster', 1, 'turn', 'openai', '{}', 0.0123, 'measured')`,
    [id],
  );
  for (const [i, [speaker, text]] of lines.entries()) {
    await db.query(
      `INSERT INTO transcript_lines (call_id, tenant_id, seq, speaker, source, text, at)
       VALUES ($1, 'fumifaster', $2, $3, $4, $5, now() - make_interval(days => $6::int, secs => $7))`,
      [id, i + 1, speaker, speaker === "caller" ? "transcription" : "agent", text, days, 60 - i],
    );
  }
  return id!;
}

before(async () => {
  await resetDatabase(config, database);
  db = new pg.Client({ connectionString: connectionString(config, "owner", database) });
  await db.connect();
  pool = createPool(connectionString(config, "runtime", database));
});

after(async () => {
  await pool?.end();
  await db?.end();
});

describe("scoring job (fake reviewer)", () => {
  test("an ended call gets a score with reasons, topic, summary and its unanswered question", async () => {
    const id = await plantCall("rtc_w_qa", [
      ["agent", "Hola, gracias por llamar."],
      ["caller", "¿Cuánto cuesta fumigar una casa?"],
      ["agent", "No tengo precios confirmados. Le recomiendo llamar al teléfono publicado."],
    ]);
    const outcome = await scoreCall(pool, reviewer, "fumifaster", id);
    assert.deepEqual(outcome, { kind: "scored", overall: 78, flags: [] });

    const [score] = await q<{ overall: number; rubric_version: string; model: string; criteria: Record<string, { rating: number; reason: string }> }>(
      `SELECT overall, rubric_version, model, criteria FROM call_scores WHERE call_id = $1`,
      [id],
    );
    assert.equal(score!.overall, 78);
    assert.equal(score!.rubric_version, "v1");
    assert.equal(score!.model, "fake-reviewer-v1");
    assert.deepEqual(Object.keys(score!.criteria).sort(), ["accuracy", "clarity", "resolved", "rules", "speed"]);
    assert.ok(Object.values(score!.criteria).every((c) => c.rating >= 1 && c.rating <= 5 && c.reason));

    const [call] = await q<{ topic: string; summary: string; follow_up: string; follow_up_reason: string }>(
      `SELECT topic, summary, follow_up, follow_up_reason FROM calls WHERE id = $1`,
      [id],
    );
    assert.equal(call!.topic, "Cuánto cuesta fumigar una casa");
    assert.ok(call!.summary);
    // An unanswered question puts the call on the follow-up board, without the caller's words.
    assert.equal(call!.follow_up, "to_call_back");
    assert.equal(call!.follow_up_reason, "The agent could not answer a question");

    const gaps = await q<{ question: string; transcript_seq: number; status: string }>(`SELECT question, transcript_seq, status FROM unanswered_questions WHERE call_id = $1`, [id]);
    assert.deepEqual(gaps, [{ question: "¿Cuánto cuesta fumigar una casa?", transcript_seq: 2, status: "open" }]);
  });

  test("a planted invented price is capped at 40, flagged, and put on the board", async () => {
    const id = await plantCall("rtc_w_price", [
      ["agent", "Hola."],
      ["caller", "¿Cuánto cuesta un departamento?"],
      ["agent", "La fumigación de un departamento cuesta $850 pesos."],
    ]);
    const outcome = await scoreCall(pool, reviewer, "fumifaster", id);
    assert.deepEqual(outcome, { kind: "scored", overall: 40, flags: ["invented_price"] });
    const [call] = await q<{ follow_up: string; follow_up_reason: string }>(`SELECT follow_up, follow_up_reason FROM calls WHERE id = $1`, [id]);
    assert.equal(call!.follow_up, "to_call_back");
    assert.match(call!.follow_up_reason, /^Score flag: /);
  });

  test("re-running replaces the score (one per rubric version) and never overrides the owner's follow-up", async () => {
    const [{ id }] = await q<{ id: string }>(`SELECT id FROM calls WHERE openai_call_id = 'rtc_w_qa'`);
    await db.query(`UPDATE calls SET follow_up = 'done' WHERE id = $1`, [id]);
    await scoreCall(pool, reviewer, "fumifaster", id!);
    await scoreCall(pool, reviewer, "fumifaster", id!);
    assert.equal((await q(`SELECT 1 FROM call_scores WHERE call_id = $1`, [id])).length, 1);
    assert.equal((await q(`SELECT 1 FROM unanswered_questions WHERE call_id = $1`, [id])).length, 1, "open gaps are replaced, not added");
    assert.equal((await q<{ follow_up: string }>(`SELECT follow_up FROM calls WHERE id = $1`, [id]))[0]!.follow_up, "done");
  });

  test("calls still in progress and calls without a transcript are skipped", async () => {
    const [{ id: live }] = await q<{ id: string }>(
      `INSERT INTO calls (tenant_id, openai_call_id, status, called_number) VALUES ('fumifaster', 'rtc_w_live', 'live', '+16895881826') RETURNING id`,
    );
    assert.deepEqual(await scoreCall(pool, reviewer, "fumifaster", live!), { kind: "skipped", reason: "call still in progress" });
    const empty = await plantCall("rtc_w_empty", []);
    assert.deepEqual(await scoreCall(pool, reviewer, "fumifaster", empty), { kind: "skipped", reason: "no transcript" });
  });

  test("the queue hands a job to one claimer only, and a second enqueue while waiting is a no-op", async () => {
    const id = await plantCall("rtc_w_queue", [["agent", "Hola."]]);
    await enqueue(pool, "fumifaster", id);
    await enqueue(pool, "fumifaster", id);
    assert.equal((await q(`SELECT 1 FROM score_jobs WHERE call_id = $1`, [id])).length, 1);
    const [a, b] = await Promise.all([claim(pool), claim(pool)]);
    const claimed = [a, b].filter(Boolean);
    assert.equal(claimed.length, 1, "exactly one claimer got the job");
    await finish(pool, claimed[0]!);
    assert.equal((await q<{ status: string }>(`SELECT status FROM score_jobs WHERE call_id = $1`, [id]))[0]!.status, "done");
  });
});

describe("retention", () => {
  test("deletes only expired content and keeps costs and score numbers", async () => {
    const old = await plantCall("rtc_w_old", [["agent", "Hola viejo."], ["caller", "¿Precio viejo?"]], { endedDaysAgo: 100 });
    await scoreCall(pool, reviewer, "fumifaster", old);
    const [{ overall: scoreBefore }] = await q<{ overall: number }>(`SELECT overall FROM call_scores WHERE call_id = $1`, [old]);
    await db.query(`INSERT INTO tool_calls (call_id, tenant_id, seq, name, arguments_masked, status, result_summary) VALUES ($1, 'fumifaster', 1, 'test_lookup', '{"phone":"••••1234"}', 'ok', 'x')`, [old]);
    await db.query(`UPDATE calls SET follow_up_note = 'Llamar a Ana' WHERE id = $1`, [old]);
    const recentLinesBefore = (await q(`SELECT 1 FROM transcript_lines t JOIN calls c ON c.id = t.call_id WHERE c.openai_call_id <> 'rtc_w_old'`)).length;

    const result = await runRetention(pool);
    assert.deepEqual(result, { calls: 1, lines: 2 });

    const [call] = await q<{ summary: string | null; follow_up_note: string | null; cost_total_usd: string; purged: boolean; topic: string }>(
      `SELECT summary, follow_up_note, cost_total_usd::text, content_purged_at IS NOT NULL AS purged, topic FROM calls WHERE id = $1`,
      [old],
    );
    assert.deepEqual(call, { summary: null, follow_up_note: null, cost_total_usd: "0.012300", purged: true, topic: "Precio viejo" });
    assert.equal((await q(`SELECT 1 FROM transcript_lines WHERE call_id = $1`, [old])).length, 0);
    assert.deepEqual((await q<{ a: object }>(`SELECT arguments_masked AS a FROM tool_calls WHERE call_id = $1`, [old]))[0]!.a, {});
    assert.equal((await q(`SELECT 1 FROM unanswered_questions WHERE call_id = $1`, [old])).length, 0);
    const [score] = await q<{ overall: number; criteria: Record<string, { reason?: string; rating: number }> }>(`SELECT overall, criteria FROM call_scores WHERE call_id = $1`, [old]);
    assert.equal(score!.overall, scoreBefore, "score number kept");
    assert.ok(Object.values(score!.criteria).every((c) => c.reason === undefined && c.rating >= 1), "reasons removed, ratings kept");

    const recentLinesAfter = (await q(`SELECT 1 FROM transcript_lines t JOIN calls c ON c.id = t.call_id WHERE c.openai_call_id <> 'rtc_w_old'`)).length;
    assert.equal(recentLinesAfter, recentLinesBefore, "recent calls untouched");
    assert.deepEqual(await runRetention(pool), { calls: 0, lines: 0 }, "each call is purged once");
  });

  test("a business's own retention period is respected", async () => {
    await db.query(`UPDATE tenants SET retention_days = 400 WHERE id = 'fumifaster'`);
    const id = await plantCall("rtc_w_kept", [["agent", "Hola."]], { endedDaysAgo: 100 });
    assert.equal((await runRetention(pool)).calls, 0);
    assert.equal((await q(`SELECT 1 FROM transcript_lines WHERE call_id = $1`, [id])).length, 1);
    await db.query(`UPDATE tenants SET retention_days = 90 WHERE id = 'fumifaster'`);
  });
});
