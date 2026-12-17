import { randomUUID } from "node:crypto";
import pg from "pg";
import { z } from "zod";
import { connectionString, type DbConfig } from "../src/config.js";

/** Operator-only setup. Never promote a pre-existing login or reuse a previous bootstrap. */
export async function bootstrapOwner(config: DbConfig, address: string): Promise<void> {
  const email = address.trim().toLowerCase();
  if (email.length > 254 || !z.email().safeParse(email).success) throw new Error("Enter a valid owner email.");
  const client = new pg.Client({ connectionString: connectionString(config, "owner") });
  await client.connect();
  try {
    await client.query("BEGIN");
    // Serialize concurrent commands and staff writes before looking for the first owner.
    await client.query("LOCK TABLE platform_staff IN SHARE ROW EXCLUSIVE MODE");
    const previous = await client.query(`
      SELECT 1 FROM platform_staff WHERE role = 'platform_owner'
      UNION ALL SELECT 1 FROM admin_audit WHERE action = 'bootstrap_platform_owner'
      LIMIT 1`);
    if (previous.rowCount) throw new Error("An owner exists or was already bootstrapped. Use the staff console.");
    const existing = await client.query('SELECT 1 FROM "user" WHERE lower(email) = $1', [email]);
    if (existing.rowCount) throw new Error("This login already exists. Refusing to promote an existing account.");
    // Better Auth can issue links even when no account exists. Require a fresh link.
    await client.query(`DELETE FROM verification
      WHERE CASE WHEN identifier LIKE 'magic-link:%' THEN lower(value::jsonb->>'email') = $1 ELSE false END`, [email]);
    await client.query('INSERT INTO "user" (id, name, email, "emailVerified") VALUES ($1, $2, $2, false)', [randomUUID(), email]);
    await client.query("INSERT INTO platform_staff (email, role, added_by) VALUES ($1, 'platform_owner', 'bootstrap-owner')", [email]);
    await client.query("INSERT INTO admin_audit (admin_email, action) VALUES ($1, 'bootstrap_platform_owner')", [email]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}
