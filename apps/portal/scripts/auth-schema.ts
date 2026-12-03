// Print the SQL that creates Better Auth's tables for the portal's plugin setup.
// Used to write packages/db/drizzle/0005_auth.sql; re-run after adding a Better Auth plugin.
// Usage: node --env-file-if-exists=../../.env --import tsx scripts/auth-schema.ts > auth.sql
// (stdout only: Node prints notices such as a missing .env on stderr).
import { getMigrations } from "better-auth/db/migration";
import { magicLink, organization } from "better-auth/plugins";
import pg from "pg";
import { connectionString, loadConfig } from "@vap/db";

const config = loadConfig();
const scratch = "vap_authgen";
const admin = new pg.Client({ connectionString: connectionString(config, "owner", "postgres") });
await admin.connect();
await admin.query(`DROP DATABASE IF EXISTS ${scratch} WITH (FORCE)`);
await admin.query(`CREATE DATABASE ${scratch}`);
const pool = new pg.Pool({ connectionString: connectionString(config, "owner", scratch) });
try {
  const { compileMigrations } = await getMigrations({
    database: pool,
    plugins: [organization(), magicLink({ sendMagicLink: async () => undefined })],
  });
  console.log(await compileMigrations());
} finally {
  await pool.end();
  await admin.query(`DROP DATABASE IF EXISTS ${scratch} WITH (FORCE)`);
  await admin.end();
}
