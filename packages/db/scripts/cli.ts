// npm run db:migrate | db:seed | db:reset  (from the repository root)
import { loadConfig } from "../src/config.js";
import { createDatabaseIfMissing, migrateDatabase, resetDatabase, seedDatabase } from "../src/setup.js";

const command = process.argv[2];
const config = loadConfig();
const database = config.database;

switch (command) {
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
  default:
    console.error("Usage: cli.ts migrate|seed|reset");
    process.exit(1);
}
