// Reset the test database before the browser tests and give the seeded users a test-only password.
import pg from "pg";
import { connectionString, loadConfig } from "@vap/db";
import { resetDatabase } from "@vap/db/setup";
import { E2E_PASSWORD } from "../playwright.config";

export default async function globalSetup() {
  process.env.SEED_OWNER_PASSWORD = E2E_PASSWORD;
  const config = loadConfig();
  await resetDatabase(config, config.testDatabase);
  // The seeded businesses are in Mexico, so they would default to Spanish (B9, gate G6). The
  // browser tests read English words; tests of Spanish set a business's language themselves.
  const client = new pg.Client({ connectionString: connectionString(config, "owner", config.testDatabase) });
  await client.connect();
  await client.query("UPDATE tenants SET locale = 'en-US'");
  await client.end();
}
