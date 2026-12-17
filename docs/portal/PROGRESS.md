# Call portal progress (initial build log)

Plan: `SyncedProjects/voice-agent-platform/technical/history/portal-iterations.md` (synced at `docs/project/technical/history/portal-iterations.md`).

**Status (2026-12-17):** This log records the original I0–I19 call portal iterations (PRs #3–#23). All subsequent production releases (PRs #24–#79, including Lightsail deployment, Business Partner approvals, English on request, configurable `/dashboard`, `/console/docs`, `/help`, and production passwords) are tracked in [CHANGELOG.md](../../CHANGELOG.md) and [Production readiness](../project/technical/production-readiness.md).

**Platform UI loop (done 2026-12-04):** [Platform UI plan](platform-ui-plan.md), P1–P12.

**Next loop (planned 2026-12-04):** [Billing and onboarding plan](billing-onboarding-plan.md): plans with included minutes and overage, usage, Stripe in test mode, subscription lifecycle, Spanish for businesses, assisted onboarding to the first real call (B1–B14). Waits on owner gates G1–G6.

**Knowledge loop (started 2026-12-07):** [Knowledge framework plan](knowledge-plan.md), K1–K6: tabs, learning from caller questions, sector templates, opt-in switches, platform insights.

**Order (decided 2026-12-02): build first, test last.** Build iterations close with `npm run verify` plus a smoke check; new automated tests, including the fake OpenAI server (I2), wait for the test batch at the end (I2, I18, I19). Rows are picked in table order.

## Gates

| ID | Status | Decision |
|---|---|---|
| R | delegated | 2026-12-03: owner said to keep going without waiting; the agent merges each iteration's PR once its checks pass |
| D1 | use default | 2026-12-02: email magic link; dev prints the link to the server console |
| D2 | use default | 2026-12-02: English; all visible strings in one messages file per screen |
| D3 | use default | 2026-12-02: cost visible to platform admin only; businesses see minutes |
| D4 | use default | 2026-12-02: fake reviewer in tests, model set by config; owner picks the real model after 10–20 test calls |
| H1 | call done; recording open | 2026-12-03: first real call passed end to end (Twilio → OpenAI → agent → Postgres → portal → scoring); see [First live call](../local-test-setup.md#first-live-call-2026-12-03). Still open: an anonymized recording of a real call's events for the test fixtures |
| H2 | open | |

## Iterations

| ID | Iteration | Status | PR | Updated | Notes |
|---|---|---|---|---|---|
| I0 | Workspace, verify command, tracker | done | [PR 3](https://github.com/Yeshua933/Voice-agent-platform/pull/3) | 2026-12-02 | Agent in `apps/agent`, `packages/db` placeholder, `npm run verify`; `.env` stays at repo root |
| I1 | Postgres, schema, RLS | done | [PR 4](https://github.com/Yeshua933/Voice-agent-platform/pull/4) | 2026-12-02 | 12 tables, RLS on 11 tenant tables, vap_app/vap_admin/vap_runtime roles; users and memberships wait for Better Auth (I6) |
| I3 | Tenant, context, call record | done | [PR 5](https://github.com/Yeshua933/Voice-agent-platform/pull/5) | 2026-12-02 | Smoke check passed with a local stand-in for OpenAI; needs `?X-Called-Number={{To}}` in the TwiML Bin, confirmed at H1 |
| I4 | Live transcript and call end | done | [PR 6](https://github.com/Yeshua933/Voice-agent-platform/pull/6) | 2026-12-02 | Smoke check passed with the scripted fake OpenAI; event names checked against openai SDK v6 types, real events confirmed at H1 |
| I5 | Cost capture | done | [PR 7](https://github.com/Yeshua933/Voice-agent-platform/pull/7) | 2026-12-03 | Fake call total $0.017180 matches a hand calculation; transcription default changed to gpt-realtime-whisper (owner to confirm) |
| I6 | TanStack Start spike | done | [PR 8](https://github.com/Yeshua933/Voice-agent-platform/pull/8) | 2026-12-03 | Passed: TanStack Start kept (no Next.js fallback). Magic link, SSE from LISTEN under 1 s, resume after server restart, production Node build |
| I7 | Portal shell and call history | done | [PR 9](https://github.com/Yeshua933/Voice-agent-platform/pull/9) | 2026-12-03 | Smoke-checked in browser incl. 375 px; React Table pinned to v8 (v9 has a new API) |
| I8 | Live calls inbox (A) | done | [PR 10](https://github.com/Yeshua933/Voice-agent-platform/pull/10) | 2026-12-03 | Smoke: full fake call through the agent in two tabs, both <0.2 s; reload mid-call no gaps; 375 px phone flow. H1 (real call) not done yet |
| I9 | Business context editor | done | [PR 12](https://github.com/Yeshua933/Voice-agent-platform/pull/12) | 2026-12-03 | Smoke: call started before publish kept v1, call after got v2 (checked in the accept request). Sections limited to the current profile fields |
| I10 | Live cost in the inbox | done | [PR 13](https://github.com/Yeshua933/Voice-agent-platform/pull/13) | 2026-12-03 | Admin sees total rise each turn, final $0.017180 = DB; owner receives cost: null. Interim admin = env list + seeded admin member of both businesses (I14 replaces) |
| I11 | Scoring job | done | [PR 14](https://github.com/Yeshua933/Voice-agent-platform/pull/14) | 2026-12-03 | Fake reviewer: auto-scored fake call 78; planted price capped 40; re-run keeps one score. Custom SKIP LOCKED queue instead of pg-boss; OpenAI reviewer written but not run (D4) |
| I12 | Score in the inbox | done | [PR 15](https://github.com/Yeshua933/Voice-agent-platform/pull/15) | 2026-12-03 | Smoke: score appeared live (same second as worker), evidence link highlighted line 5, Disagree + note saved and reloaded, flag shown on planted call, admin sparkline |
| I13 | Follow-up board (B) | done | [PR 16](https://github.com/Yeshua933/Voice-agent-platform/pull/16) | 2026-12-03 | Smoke: sent from inbox → appeared on board in other tab; moved, assigned, noted, Done; inbox shows Done; no transcript line on board. Fixed I12 list score badges |
| I14 | Platform admin overview | done | [PR 17](https://github.com/Yeshua933/Voice-agent-platform/pull/17) | 2026-12-03 | Smoke: overview matches DB; view-as logged view_as + view_call; owner 404 on all 5 admin pages; add business created draft context + owner. Monthly cost view and spend alert not built |
| I15 | Gaps panel | done | [PR 18](https://github.com/Yeshua933/Voice-agent-platform/pull/18) | 2026-12-03 | Smoke: 2 open gaps grouped; Answer it → FAQ; publish v4 resolved both by v4. Added FAQs to profile (prompt unchanged without FAQs); price check uses FAQ answers |
| I16 | Tool call framework and log | done | [PR 19](https://github.com/Yeshua933/Voice-agent-platform/pull/19) | 2026-12-03 | Smoke: test tool ran, result sent back, phone stored ••••4567, disabled tool refused; tool lines live. Only the test tool exists |
| I17 | Privacy and retention | done | [PR 20](https://github.com/Yeshua933/Voice-agent-platform/pull/20) | 2026-12-03 | Smoke: 100-day-old call purged (lines, tool args, summary, reasons), cost and score kept, recent calls untouched, re-run purges 0; logs free of transcript text. Next gate H2 after the test batch |
| I2 | Fake OpenAI Realtime server (test batch) | done | [PR 21](https://github.com/Yeshua933/Voice-agent-platform/pull/21) | 2026-12-03 | packages/fake-realtime + 3 fixtures; replay test runs the real agent: 6 new tests pass. No real recording yet (H1) |
| I18 | Agent and job tests | done | [PR 22](https://github.com/Yeshua933/Voice-agent-platform/pull/22) | 2026-12-03 | 49 tests in verify. First verification of the failed-accept retry (works) |
| I19 | Portal browser tests | done | [PR 23](https://github.com/Yeshua933/Voice-agent-platform/pull/23) | 2026-12-03 | 13 Playwright tests on installed Chrome; verify runs 62 tests. All iterations done: the loop stops at H2 |

Statuses: `todo`, `in_progress`, `in_review`, `blocked`, `done`. A gate is cleared when its Status is `cleared` or `use default`.
