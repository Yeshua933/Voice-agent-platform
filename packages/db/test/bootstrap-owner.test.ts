import assert from "node:assert/strict";
import test from "node:test";
import pg from "pg";
import { bootstrapOwner } from "../scripts/bootstrap-owner.js";
import { connectionString, loadConfig } from "../src/config.js";
import { migrateDatabase, recreateDatabase } from "../src/setup.js";

test("first owner creation is atomic, exclusive and cannot restore a revoked role", async () => {
  const config = { ...loadConfig(), database: loadConfig().testDatabase };
  await recreateDatabase(config, config.database);
  await migrateDatabase(config, config.database);
  const db = new pg.Client({ connectionString: connectionString(config, "owner") });
  await db.connect();
  try {
    await assert.rejects(bootstrapOwner(config, "invalid"), /valid owner email/);
    await db.query(`INSERT INTO "user" (id, name, email, "emailVerified") VALUES ('existing','Existing','existing@example.com',true)`);
    await assert.rejects(bootstrapOwner(config, "Existing@example.com"), /already exists/);
    await db.query("INSERT INTO platform_staff (email, role, added_by) VALUES ('staff@example.com','support','test')");
    await assert.rejects(bootstrapOwner(config, "staff@example.com"), { code: "23505" });
    assert.equal((await db.query('SELECT * FROM "user"')).rowCount, 1);
    for (const email of ["A@example.com", "B@example.com"]) {
      await db.query(`INSERT INTO verification (id, identifier, value, "expiresAt")
        VALUES ($1, 'magic-link:' || $1, $2, now() + interval '10 minutes')`, [email, JSON.stringify({ type: "magic-link", email })]);
    }
    const results = await Promise.allSettled(["A@example.com", "B@example.com"].map((email) => bootstrapOwner(config, email)));
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    const owners = await db.query(`SELECT email, "emailVerified" FROM "user" JOIN platform_staff USING (email) WHERE role = 'platform_owner'`);
    assert.equal(owners.rowCount, 1);
    assert.match(owners.rows[0].email, /^[ab]@example.com$/);
    assert.equal(owners.rows[0].emailVerified, false);
    const remaining = await db.query("SELECT lower(id) AS email FROM verification");
    assert.equal(remaining.rowCount, 1);
    assert.notEqual(remaining.rows[0].email, owners.rows[0].email);
    assert.equal((await db.query("SELECT 1 FROM admin_audit WHERE action = 'bootstrap_platform_owner'")).rowCount, 1);
    await db.query("DELETE FROM platform_staff WHERE role = 'platform_owner'");
    await assert.rejects(bootstrapOwner(config, "third@example.com"), /already bootstrapped/);
    assert.equal((await db.query('SELECT * FROM "user"')).rowCount, 2);
  } finally {
    await db.end();
  }
});
