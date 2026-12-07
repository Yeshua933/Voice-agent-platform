// Proves each business's rows are walled off from the others in every tenant table.
// Needs the local container: npm run db:up (the root `verify` script starts it).

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { eq, sql } from "drizzle-orm";
import pg from "pg";
import { createPool, withAdmin, withTenant } from "../src/client.js";
import { connectionString, loadConfig } from "../src/config.js";
import {
  callEvents,
  callRatings,
  callScores,
  calls,
  costLines,
  priceRates,
  scoreJobs,
  tenantFeatures,
  usageNotices,
  toolCalls,
  transcriptLines,
  unansweredQuestions,
  knowledgeTopics,
} from "../src/schema.js";
import { DEMO_TENANT_ID, FUMIFASTER_TENANT_ID } from "../src/seed.js";
import { resetDatabase } from "../src/setup.js";

const config = loadConfig();
const database = config.testDatabase;
let pool: pg.Pool;

/** Every public table that holds business data: has a tenant_id column, plus tenants itself. */
async function tenantTables(): Promise<string[]> {
  // pg_attribute, not information_schema: the runtime login has no table rights, and
  // information_schema hides tables a role cannot access.
  const result = await pool.query<{ table_name: string }>(
    `SELECT c.relname AS table_name FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
     WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
       AND a.attname = 'tenant_id' AND NOT a.attisdropped
     ORDER BY c.relname`,
  );
  return ["tenants", ...result.rows.map((r) => r.table_name)];
}

/** Drizzle wraps Postgres errors; the database's own message is in `cause`. */
async function rejectsWith(promise: Promise<unknown>, pattern: RegExp): Promise<void> {
  await assert.rejects(promise, (error: Error) => {
    const messages = [error.message, (error.cause as Error | undefined)?.message ?? ""].join(" | ");
    assert.match(messages, pattern);
    return true;
  });
}

function tenantColumn(table: string): string {
  return table === "tenants" ? "id" : "tenant_id";
}

async function addSampleCall(tenantId: string, openaiCallId: string): Promise<void> {
  await withAdmin(pool, async (db) => {
    const [rate] = await db.select().from(priceRates).limit(1);
    const [call] = await db
      .insert(calls)
      .values({ tenantId, openaiCallId, calledNumber: "+15555550199", callerMasked: "••••0000", status: "ended" })
      .returning();
    const callId = call!.id;
    await db.insert(transcriptLines).values([
      { callId, tenantId, seq: 1, speaker: "agent", source: "agent", text: "Hola, ¿en qué le puedo ayudar?" },
      { callId, tenantId, seq: 2, speaker: "caller", source: "transcription", text: "¿Cuánto cuesta?" },
    ]);
    await db.insert(callEvents).values({ callId, tenantId, type: "accepted" });
    await db.insert(costLines).values({
      callId, tenantId, seq: 1, part: "turn", provider: "openai",
      quantities: { audio_output_tokens: 100 }, rateId: rate!.id, costUsd: "0.002000", basis: "measured",
    });
    await db.insert(toolCalls).values({ callId, tenantId, seq: 3, name: "check_service_area", status: "ok" });
    await db.insert(callScores).values({ callId, tenantId, overall: 80, criteria: {}, rubricVersion: "test", model: "fake" });
    await db.insert(callRatings).values({ callId, tenantId, userId: "test-user", thumbsUp: true });
    const [topic] = await db.insert(knowledgeTopics).values({ tenantId, key: `test:${callId}`, label: "Precios" }).returning({ id: knowledgeTopics.id });
    await db.insert(unansweredQuestions).values({ tenantId, callId, transcriptSeq: 2, question: "¿Cuánto cuesta?", topicId: topic!.id });
    await db.insert(scoreJobs).values({ tenantId, callId });
    await db.insert(tenantFeatures).values({ tenantId, key: "follow_ups", enabled: true, updatedBy: "test" });
    await db.insert(usageNotices).values({ tenantId, period: "2026-12-01", kind: "included_80", usedMinutes: 800, includedMinutes: 1000, extraLimit: 0 });
  });
}

before(async () => {
  try {
    await resetDatabase(config, database);
  } catch (error) {
    throw new Error(`Could not reset test database "${database}". Is Postgres running? Run: npm run db:up`, { cause: error });
  }
  pool = createPool(connectionString(config, "runtime", database));
  await addSampleCall(FUMIFASTER_TENANT_ID, "rtc_test_fumifaster");
  await addSampleCall(DEMO_TENANT_ID, "rtc_test_demo");
});

after(async () => {
  await pool?.end();
});

describe("row-level security", () => {
  test("every tenant table has RLS enabled and forced", async () => {
    const tables = await tenantTables();
    assert.ok(tables.length >= 11, `expected at least 11 tenant tables, found ${tables.join(", ")}`);
    const result = await pool.query<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }>(
      `SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class
       WHERE relnamespace = 'public'::regnamespace AND relname = ANY($1)`,
      [tables],
    );
    for (const row of result.rows) {
      assert.ok(row.relrowsecurity && row.relforcerowsecurity, `RLS not enabled and forced on ${row.relname}`);
    }
    assert.equal(result.rowCount, tables.length);
  });

  for (const [self, other] of [
    [FUMIFASTER_TENANT_ID, DEMO_TENANT_ID],
    [DEMO_TENANT_ID, FUMIFASTER_TENANT_ID],
  ] as const) {
    test(`tenant "${self}" sees its own rows and none of "${other}" in every table`, async () => {
      const tables = await tenantTables();
      for (const table of tables) {
        const column = tenantColumn(table);
        const counts = await withTenant(pool, self, (db) =>
          db.execute<{ own: number; other: number }>(
            sql.raw(
              `SELECT count(*) FILTER (WHERE ${column} = '${self}')::int AS own,
                      count(*) FILTER (WHERE ${column} <> '${self}')::int AS other
               FROM ${table}`,
            ),
          ),
        );
        const row = counts.rows[0]!;
        assert.ok(row.own > 0, `${table}: test data missing for ${self}`);
        assert.equal(row.other, 0, `${table}: ${self} can see ${row.other} rows of another tenant`);
      }
      // The admin role does see both tenants, which shows the sample data covers both.
      const all = await withAdmin(pool, (db) => db.select({ tenantId: calls.tenantId }).from(calls));
      assert.deepEqual(new Set(all.map((c) => c.tenantId)), new Set([FUMIFASTER_TENANT_ID, DEMO_TENANT_ID]));
    });
  }

  test("a tenant cannot write rows for another tenant", async () => {
    await rejectsWith(
      withTenant(pool, FUMIFASTER_TENANT_ID, (db) =>
        db.insert(calls).values({ tenantId: DEMO_TENANT_ID, openaiCallId: "rtc_cross_write", calledNumber: "+15555550100" }),
      ),
      /row-level security/,
    );
  });

  test("a tenant cannot move its rows to another tenant", async () => {
    await rejectsWith(
      withTenant(pool, DEMO_TENANT_ID, (db) =>
        db.update(calls).set({ tenantId: FUMIFASTER_TENANT_ID }).where(eq(calls.tenantId, DEMO_TENANT_ID)),
      ),
      /row-level security/,
    );
  });

  test("with no tenant set, vap_app sees nothing", async () => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL ROLE vap_app");
      const result = await client.query("SELECT count(*)::int AS n FROM calls");
      assert.equal(result.rows[0].n, 0);
      await client.query("ROLLBACK");
    } finally {
      client.release();
    }
  });

  test("the runtime login has no table rights without switching role", async () => {
    await assert.rejects(pool.query("SELECT 1 FROM calls"), /permission denied/);
  });

  test("tenants can read price rates but not change them", async () => {
    const rates = await withTenant(pool, DEMO_TENANT_ID, (db) => db.select().from(priceRates));
    assert.ok(rates.length > 0);
    await rejectsWith(
      withTenant(pool, DEMO_TENANT_ID, (db) =>
        db.insert(priceRates).values({ provider: "x", sku: "y", unit: "minute", usdPerUnit: "1", effectiveFrom: "2026-12-02" }),
      ),
      /permission denied/,
    );
  });
});

describe("seed", () => {
  test("each business has one published context v1 and a phone number", async () => {
    for (const tenantId of [FUMIFASTER_TENANT_ID, DEMO_TENANT_ID]) {
      const rows = await withTenant(pool, tenantId, (db) =>
        db.execute<{ versions: number; published: number; numbers: number }>(sql`
          SELECT (SELECT count(*)::int FROM context_versions) AS versions,
                 (SELECT count(*)::int FROM context_versions WHERE status = 'published' AND version = 1) AS published,
                 (SELECT count(*)::int FROM phone_numbers WHERE active) AS numbers`),
      );
      assert.deepEqual(rows.rows[0], { versions: 1, published: 1, numbers: 1 });
    }
  });

  test("money is exact: costs as numeric(12,6), prices businesses pay as MXN numeric(12,2)", async () => {
    const result = await pool.query(
      `SELECT c.relname AS table_name, a.attname AS column_name,
              information_schema._pg_numeric_precision(a.atttypid, a.atttypmod) AS numeric_precision,
              information_schema._pg_numeric_scale(a.atttypid, a.atttypmod) AS numeric_scale
       FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
       WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
         AND a.atttypid = 'numeric'::regtype AND NOT a.attisdropped`,
    );
    assert.ok(result.rowCount! >= 5);
    // Billing (B1): what a business pays is in pesos with two decimals; everything else is a cost.
    const pesos = new Set(["plans.price_mxn", "plans.overage_mxn_per_minute", "subscriptions.price_mxn", "subscriptions.overage_mxn_per_minute", "plan_provider_prices.amount_mxn", "plan_provider_prices.overage_amount_mxn", "billing_adjustments.amount_mxn", "subscriptions.pending_price_mxn"]);
    for (const row of result.rows) {
      const column = `${row.table_name}.${row.column_name}`;
      assert.deepEqual([row.numeric_precision, row.numeric_scale], pesos.has(column) ? [12, 2] : [12, 6], column);
    }
  });
});
