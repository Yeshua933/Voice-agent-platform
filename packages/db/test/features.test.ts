// Feature switches (P4) and business suspension (P8) at the database level.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { sql } from "drizzle-orm";
import { createPool, findTenantByNumber, withAdmin, withTenant } from "../src/client.js";
import { connectionString, loadConfig } from "../src/config.js";
import { featureStates, isEnabled, setTenantFeature } from "../src/features.js";
import { DEMO_TENANT_ID, FUMIFASTER_TENANT_ID } from "../src/seed.js";
import { resetDatabase } from "../src/setup.js";

const config = loadConfig();
const database = config.testDatabase;
let pool: ReturnType<typeof createPool>;

before(async () => {
  await resetDatabase(config, database);
  pool = createPool(connectionString(config, "runtime", database));
});
after(async () => {
  await pool?.end();
});

const kill = (key: string, killed: boolean) => withAdmin(pool, (db) => db.execute(sql`UPDATE features SET killed = ${killed} WHERE key = ${key}`));

describe("feature switches", () => {
  test("a fresh business gets each feature's default", async () => {
    const states = await featureStates(pool, FUMIFASTER_TENANT_ID);
    assert.equal(states.follow_ups, true);
    assert.equal(states.scoring, true);
    assert.equal(states["scoring.ai_reviewer"], false, "AI reviewer waits for gate D4");
    assert.equal(states.branding, false);
    assert.equal(states.ai_assistant, false, "AI screen assistant is off by default for client businesses");
    assert.equal(await isEnabled(pool, FUMIFASTER_TENANT_ID, "tools.unknown"), false, "unknown keys read as off");
  });

  test("a business's own setting wins over the default, and only for that business", async () => {
    await setTenantFeature(pool, { tenantId: FUMIFASTER_TENANT_ID, key: "follow_ups", enabled: false, reason: "test", by: "test" });
    assert.equal(await isEnabled(pool, FUMIFASTER_TENANT_ID, "follow_ups"), false);
    assert.equal(await isEnabled(pool, DEMO_TENANT_ID, "follow_ups"), true);
    // Setting it again updates the same row.
    await setTenantFeature(pool, { tenantId: FUMIFASTER_TENANT_ID, key: "follow_ups", enabled: true, reason: "back", by: "test" });
    const rows = await withAdmin(pool, (db) => db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM tenant_features WHERE key = 'follow_ups'`));
    assert.equal(rows.rows[0]!.n, 1);
    assert.equal(await isEnabled(pool, FUMIFASTER_TENANT_ID, "follow_ups"), true);
  });

  test("the kill switch turns a feature off for every business, whatever their own setting", async () => {
    await setTenantFeature(pool, { tenantId: DEMO_TENANT_ID, key: "scoring", enabled: true, reason: "explicitly on", by: "test" });
    await kill("scoring", true);
    try {
      assert.equal(await isEnabled(pool, FUMIFASTER_TENANT_ID, "scoring"), false);
      assert.equal(await isEnabled(pool, DEMO_TENANT_ID, "scoring"), false);
    } finally {
      await kill("scoring", false);
    }
    assert.equal(await isEnabled(pool, DEMO_TENANT_ID, "scoring"), true);
  });

  test("a business reads its own switches and none of another's; it cannot change them", async () => {
    await setTenantFeature(pool, { tenantId: DEMO_TENANT_ID, key: "branding", enabled: true, reason: "test", by: "test" });
    const seen = await withTenant(pool, FUMIFASTER_TENANT_ID, (db) => db.execute<{ tenant_id: string }>(sql`SELECT tenant_id FROM tenant_features`));
    assert.ok(seen.rows.every((r) => r.tenant_id === FUMIFASTER_TENANT_ID));
    // Drizzle wraps the Postgres error; the database's own message is in `cause`.
    await assert.rejects(withTenant(pool, DEMO_TENANT_ID, (db) => db.execute(sql`UPDATE tenant_features SET enabled = false WHERE tenant_id = ${DEMO_TENANT_ID}`)), (e: Error) => {
      assert.match(`${e.message} ${(e.cause as Error | undefined)?.message ?? ""}`, /permission denied/);
      return true;
    });
  });
});

describe("suspension", () => {
  test("a suspended business's numbers resolve to no business, so the agent refuses the call", async () => {
    const number = "+16895881826";
    assert.equal(await findTenantByNumber(pool, number), FUMIFASTER_TENANT_ID);
    await withAdmin(pool, (db) => db.execute(sql`UPDATE tenants SET suspended_at = now() WHERE id = ${FUMIFASTER_TENANT_ID}`));
    try {
      assert.equal(await findTenantByNumber(pool, number), null);
      assert.equal(await findTenantByNumber(pool, "+15555550100"), DEMO_TENANT_ID, "other businesses keep working");
    } finally {
      await withAdmin(pool, (db) => db.execute(sql`UPDATE tenants SET suspended_at = NULL WHERE id = ${FUMIFASTER_TENANT_ID}`));
    }
    assert.equal(await findTenantByNumber(pool, number), FUMIFASTER_TENANT_ID);
  });
});
