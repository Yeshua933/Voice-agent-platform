// One Postgres pool per portal process, connected as the runtime login role.
// Every query goes through withTenant() or withAdmin() from @vap/db.
import { connectionString, createPool, loadConfig } from "@vap/db";

const g = globalThis as typeof globalThis & { __vapPool?: ReturnType<typeof createPool> };
export const pool = (g.__vapPool ??= createPool(connectionString(loadConfig(), "runtime")));
