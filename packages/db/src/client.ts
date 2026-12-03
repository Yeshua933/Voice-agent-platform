// How the agent and the portal talk to Postgres.
//
// Connect with the runtime login role (connectionString(config, "runtime")). It has no
// table rights of its own: every query runs inside withTenant() or withAdmin(), which
// switch to vap_app or vap_admin for that transaction only.

import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema.js";

export type Db = NodePgDatabase<typeof schema>;

export function createPool(connectionString: string): pg.Pool {
  const pool = new pg.Pool({ connectionString, max: 10 });
  // An idle connection dropped by the server (restart, db:reset) emits "error" on the pool.
  // Without a listener Node exits, which would cut off live calls; the pool replaces the client.
  pool.on("error", (error) => console.error(`Postgres idle connection lost: ${error.message}`));
  return pool;
}

async function inTransaction<T>(
  pool: pg.Pool,
  setup: (client: pg.PoolClient) => Promise<void>,
  fn: (db: Db) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await setup(client);
    const result = await fn(drizzle(client, { schema }));
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

/** Run fn as vap_app with row-level security limited to one tenant. */
export function withTenant<T>(pool: pg.Pool, tenantId: string, fn: (db: Db) => Promise<T>): Promise<T> {
  if (!tenantId) throw new Error("withTenant needs a tenant ID");
  return inTransaction(
    pool,
    async (client) => {
      await client.query("SET LOCAL ROLE vap_app");
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
    },
    fn,
  );
}

/**
 * Which business owns this called number (E.164, e.g. +16895881826)? Returns null for an
 * unknown or inactive number. Runs as vap_app with no tenant set; the database function
 * tenant_for_number() is the only cross-tenant read it can make.
 */
export async function findTenantByNumber(pool: pg.Pool, e164: string): Promise<string | null> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL ROLE vap_app");
    const result = await client.query<{ tenant_id: string | null }>("SELECT tenant_for_number($1) AS tenant_id", [e164]);
    await client.query("COMMIT");
    return result.rows[0]?.tenant_id ?? null;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

/** Run fn as vap_admin, which reads across tenants. Platform admin pages and jobs only. */
export function withAdmin<T>(pool: pg.Pool, fn: (db: Db) => Promise<T>): Promise<T> {
  return inTransaction(
    pool,
    async (client) => {
      await client.query("SET LOCAL ROLE vap_admin");
    },
    fn,
  );
}
