# Changelog

## Unreleased — 2026-12-02 (portal I1)

- Add local Postgres 17 in Podman (`npm run db:up`, `db:migrate`, `db:seed`, `db:reset`, `db:generate`) on 127.0.0.1:5433.
- Add the Drizzle schema for every planned portal table, including cost, tool call, score, rating, gaps and follow-up fields; money as `numeric(12,6)`.
- Add row-level security on every tenant table and `withTenant()` / `withAdmin()` helpers; the runtime login has no table rights until it switches role.
- Seed Fumifaster and a Demo business with context v1 and price rates from `docs/costs.md`.
- `npm run verify` now starts the database first; a test proves no business can read or write another's rows in any table.

## Unreleased — 2026-12-02 (portal I0)

- Convert to npm workspaces: agent moved to `apps/agent/`, empty `packages/db/` placeholder, shared `tsconfig.base.json`.
- Add root `verify` (typecheck + tests in every workspace), `check` and `test` scripts; `.env` stays at the repository root.
- Add `docs/portal/PROGRESS.md` to track the call portal iterations.
- No behavior change.

## Unreleased — 2026-12-02 (docs)

- Add docs/local-test-setup.md: LastPass secrets, .env on port 3100, Tailscale Funnel, OpenAI webhook, Twilio number via TwiML Bin, Mexico forwarding plan.
- Add docs/costs.md with list prices, a per-call estimate and a spend log.
- First live call still pending.

## 0.1.0 — 2026-12-01 (prototype)

- Introduce a signed incoming-call webhook, SIP acceptance and a sideband greeting.
- Add a public-information business profile and Spanish prompt builder.
- Add in-memory duplicate-call protection and unit tests.
- Not deployed or live-call verified; lead capture and all business actions remain planned.
