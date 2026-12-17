// npm run db:migrate | db:seed | db:reset  (from the repository root)
import { loadConfig } from "../src/config.js";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { connectionString } from "../src/config.js";
import { setDevPassword } from "../src/dev-password.js";
import { seedRoleUsers } from "../src/seed.js";
import { bootstrapOwner } from "./bootstrap-owner.js";
import { loadDemoDraft } from "./load-demo-draft.js";
import { createDatabaseIfMissing, migrateDatabase, resetDatabase, seedDatabase } from "../src/setup.js";

const command = process.argv[2];
const config = loadConfig();
const database = config.database;

switch (command) {
  case "bootstrap-owner": {
    if (process.argv.length !== 4) {
      console.error("Usage: cli.ts bootstrap-owner <email>");
      process.exit(1);
    }
    try {
      await bootstrapOwner(config, process.argv[3]!);
      console.log("First platform owner created. Request a fresh email link at /sign-in.");
    } catch (error) {
      console.error(error instanceof Error ? error.message : "Owner creation failed.");
      process.exitCode = 1;
    }
    break;
  }
  case "migrate":
    await createDatabaseIfMissing(config, database);
    await migrateDatabase(config, database);
    console.log(`Migrated database "${database}".`);
    break;
  case "seed":
    await seedDatabase(config, database);
    console.log(`Seeded database "${database}".`);
    break;
  case "reset":
    await resetDatabase(config, database);
    console.log(`Reset database "${database}": dropped, migrated and seeded.`);
    break;
  case "set-password": {
    // npm run db:set-password -- owner@fumifaster.test   (password from SEED_OWNER_PASSWORD)
    const email = process.argv[3];
    const password = process.env.SEED_OWNER_PASSWORD;
    if (!email || !password) {
      console.error("Usage: SEED_OWNER_PASSWORD=... npm run db:set-password -- <email>");
      process.exit(1);
    }
    const client = new pg.Client({ connectionString: connectionString(config, "owner", database) });
    await client.connect();
    const ok = await setDevPassword(drizzle(client), email, password);
    await client.end();
    console.log(ok ? `Password set for ${email} (development sign-in only).` : `No user with email ${email}.`);
    if (!ok) process.exit(1);
    break;
  }
  case "seed-roles": {
    // Add one test user per role to an existing database (P3). Passwords from SEED_OWNER_PASSWORD.
    const client = new pg.Client({ connectionString: connectionString(config, "owner", database) });
    await client.connect();
    await seedRoleUsers(drizzle(client));
    await client.end();
    console.log(`Added role test users to "${database}" (existing users left alone).`);
    break;
  }
  case "load-demo-draft": {
    if (process.argv.length !== 5) {
      console.error("Usage: cli.ts load-demo-draft <tenant-id> <profile.json>");
      process.exit(1);
    }
    try {
      const { version, updated } = await loadDemoDraft(config, process.argv[3]!, process.argv[4]!);
      console.log(`${updated ? "Updated" : "Created"} draft v${version} for "${process.argv[3]}". Review and publish in the portal.`);
    } catch (error) {
      console.error(error instanceof Error ? error.message : "Failed to load demo draft.");
      process.exitCode = 1;
    }
    break;
  }
  default:
    console.error("Usage: cli.ts bootstrap-owner|load-demo-draft|migrate|seed|reset|set-password|seed-roles");
    process.exit(1);
}
