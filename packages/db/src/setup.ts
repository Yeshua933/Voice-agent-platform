// Create, migrate and seed a database. Used by the db:* scripts and by the tests.
// Runs as the owner (superuser) role; the agent and portal never use these functions.

import path from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { connectionString, type DbConfig } from "./config.js";
import * as schema from "./schema.js";
import { seed } from "./seed.js";

const migrationsFolder = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../drizzle");

async function withOwnerClient<T>(config: DbConfig, database: string, fn: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: connectionString(config, "owner", database) });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

export async function recreateDatabase(config: DbConfig, database: string): Promise<void> {
  await withOwnerClient(config, "postgres", async (client) => {
    const name = client.escapeIdentifier(database);
    await client.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await client.query(`CREATE DATABASE ${name}`);
  });
}

export async function createDatabaseIfMissing(config: DbConfig, database: string): Promise<void> {
  await withOwnerClient(config, "postgres", async (client) => {
    const found = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [database]);
    if (found.rowCount === 0) await client.query(`CREATE DATABASE ${client.escapeIdentifier(database)}`);
  });
}

/** The login role the agent and portal use: member of vap_app, vap_admin and vap_auth without inheriting their rights. */
async function ensureRuntimeRole(client: pg.Client, config: DbConfig): Promise<void> {
  const role = client.escapeIdentifier(config.runtimeUser);
  const password = client.escapeLiteral(config.runtimePassword);
  const exists = await client.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [config.runtimeUser]);
  await client.query(
    exists.rowCount === 0
      ? `CREATE ROLE ${role} LOGIN NOINHERIT PASSWORD ${password}`
      : `ALTER ROLE ${role} LOGIN NOINHERIT PASSWORD ${password}`,
  );
  await client.query(`GRANT vap_app TO ${role} WITH INHERIT FALSE, SET TRUE`);
  await client.query(`GRANT vap_admin TO ${role} WITH INHERIT FALSE, SET TRUE`);
  await client.query(`GRANT vap_auth TO ${role} WITH INHERIT FALSE, SET TRUE`);
}

export async function migrateDatabase(config: DbConfig, database: string): Promise<void> {
  await withOwnerClient(config, database, async (client) => {
    await migrate(drizzle(client), { migrationsFolder });
    await ensureRuntimeRole(client, config);
  });
}

export async function seedDatabase(config: DbConfig, database: string): Promise<void> {
  await withOwnerClient(config, database, async (client) => {
    await client.query("BEGIN");
    await seed(drizzle(client, { schema }));
    await client.query("COMMIT");
  });
}

export async function resetDatabase(config: DbConfig, database: string): Promise<void> {
  await recreateDatabase(config, database);
  await migrateDatabase(config, database);
  await seedDatabase(config, database);
}
