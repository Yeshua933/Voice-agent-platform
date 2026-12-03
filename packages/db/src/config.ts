// Connection settings for the local Postgres container.
// Values come from the repository-root .env; the defaults match .env.example and only
// work against the container that `npm run db:up` starts on 127.0.0.1.

export interface DbConfig {
  host: string;
  port: number;
  /** Superuser that owns the schema and runs migrations. Never used by the agent or portal at runtime. */
  ownerUser: string;
  ownerPassword: string;
  /** Login role the agent and portal use. It has no table rights until it switches to vap_app or vap_admin. */
  runtimeUser: string;
  runtimePassword: string;
  database: string;
  testDatabase: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): DbConfig {
  return {
    host: env.POSTGRES_HOST ?? "127.0.0.1",
    port: Number(env.POSTGRES_PORT ?? 5433),
    ownerUser: env.POSTGRES_USER ?? "vap_owner",
    ownerPassword: env.POSTGRES_PASSWORD ?? "vap-local-dev-only",
    runtimeUser: env.POSTGRES_RUNTIME_USER ?? "vap_runtime",
    runtimePassword: env.POSTGRES_RUNTIME_PASSWORD ?? "vap-runtime-local-dev-only",
    database: env.POSTGRES_DB ?? "vap",
    testDatabase: env.POSTGRES_TEST_DB ?? "vap_test",
  };
}

export function connectionString(config: DbConfig, as: "owner" | "runtime", database = config.database): string {
  const user = as === "owner" ? config.ownerUser : config.runtimeUser;
  const password = as === "owner" ? config.ownerPassword : config.runtimePassword;
  return `postgres://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${config.host}:${config.port}/${database}`;
}
