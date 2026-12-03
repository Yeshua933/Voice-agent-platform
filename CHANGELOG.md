# Changelog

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
