// Reset the test database before the browser tests and give the seeded users a test-only password.
import { loadConfig } from "@vap/db";
import { resetDatabase } from "@vap/db/setup";
import { E2E_PASSWORD } from "../playwright.config";

export default async function globalSetup() {
  process.env.SEED_OWNER_PASSWORD = E2E_PASSWORD;
  const config = loadConfig();
  await resetDatabase(config, config.testDatabase);
}
