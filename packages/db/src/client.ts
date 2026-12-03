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
  return new pg.Pool({ connectionString, max: 10 });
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
