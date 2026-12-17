# Voice Agent Platform

Multi-tenant TypeScript AI phone receptionist and web portal built for Spanish-first (with optional English on request) businesses in Mexico and the US. Deployed on AWS Lightsail at `https://voice.whitetower.app`.

For deployment and production operations see [docs/deploy.md](docs/deploy.md). For the local phone test setup see [docs/local-test-setup.md](docs/local-test-setup.md). For running provider costs see [docs/costs.md](docs/costs.md). For shipped releases see [CHANGELOG.md](CHANGELOG.md).

## Workspace layout

The repository is an npm workspace requiring Node.js 22+ and Podman (for local Postgres):

| Folder | What it holds |
|---|---|
| `apps/agent/` | Voice agent service: signed OpenAI Realtime SIP webhook, called-number tenant lookup, sideband WebSocket transcript capture, and spend/setup routing guards |
| `apps/portal/` | Web portal (TanStack Start, React, Better Auth): configurable `/dashboard`, live `/calls` inbox, `/follow-ups` board, `/knowledge` editor, `/help` center, and platform `/console` + `/console/docs` |
| `apps/worker/` | Background jobs: after-call scoring (`npm run worker`) and 90-day transcript retention cleanup |
| `packages/context/` | Business profile schema, prompt builder, dashboard layout config, and XSS-safe Markdown-to-HTML renderer |
| `packages/db/` | Postgres 17 schema, Drizzle migrations, row-level security (`withTenant` / `withAdmin`), seed, and operator CLI (`bootstrap-owner`, `load-demo-draft`) |
| `packages/mail/` | Email templates (sign-in magic links, invitations, password resets) and outbox/Resend delivery |
| `packages/scoring/` | Versioned call scoring rubric, deterministic guardrail checks, and AI reviewer (fake or OpenAI) |
| `packages/fake-realtime/` | Scripted stand-in for OpenAI Realtime used by automated tests and local call replays |
| `docs/project/` | Synced project documentation mirrored from the Vault (`npm run docs:sync`) and rendered live at `/console/docs` |
| `docs/help/` | Bilingual customer Help Center guides (`*.es.md` / `*.en.md`) rendered at `/help`, strictly isolated from internal docs |
| `docs/demos/` | Fictional client walkthrough profiles (such as `Hoteles Brisa Nopal` in [docs/demos/README.md](docs/demos/README.md)) |

## Documentation workflow (three-way sync)

Canonical business, product, design, marketing, operations, legal, financial, and technical notes live in the Vault (`Yeshua933/vault` under `SyncedProjects/voice-agent-platform/`). Run `npm run docs:sync` (`scripts/sync-vault-docs.mjs`) to mirror non-private Vault Markdown files into `docs/project/` (`private/**` is automatically excluded). Merging to `main` builds and deploys the updated Markdown files directly into `/console/docs` and `/help`. See [AGENTS.md](AGENTS.md) for full workflow and privacy rules.

## Run locally

```sh
npm install
cp .env.example .env
npm run db:up
npm run db:reset
npm run verify
npm run dev
```

`.env` stays at the repository root (never commit credentials). `npm run verify` starts the local database, typechecks and tests every workspace, and runs the Playwright portal tests against the test database on port 3310.

### Common commands

| Command | What it does |
|---|---|
| `npm run db:up` | Creates or starts the local `vap-postgres` (`postgres:17` on `127.0.0.1:5433`) container |
| `npm run db:migrate` | Creates the `vap` database if needed and applies Drizzle migrations in `packages/db/drizzle/` |
| `npm run db:seed` | Seeds local sample businesses, context v1, and price rates |
| `npm run db:reset` | Drops `vap`, re-applies migrations, and seeds local data |
| `npm run db:generate` | Generates a Drizzle migration after editing `packages/db/src/schema.ts` |
| `npm run dev -w apps/portal` | Starts the portal locally at `http://127.0.0.1:3300` |
| `npm run docs:sync` | Mirrors non-private Vault project docs into `docs/project/` |
| `npm run check` | Typechecks all workspaces (`tsc --noEmit`) |

## Portal and key capabilities

- **Authentication:** Production and local builds support email + password sign-in (for invited/provisioned accounts; public self-signup remains off in production unless explicitly enabled), self-service `/reset-password` via Resend email, an in-app **Set or change password** dialog in the Account menu, and magic-link sign-in as a backup.
- **Configurable Client Dashboard (`/dashboard`):** Per-business layout (`tenants.dashboard_config`) with onboarding notifications, Getting Started checklist while in Setup, live call KPIs, recent calls, open follow-ups, unanswered questions, minutes usage (never raw platform USD costs), industry presets (`Standard`, `Hotel / Hospitality`, `Home services`), and pinned highlights.
- **Live Calls (`/calls`) & Follow-ups (`/follow-ups`):** Real-time Server-Sent Events (Postgres `LISTEN`) streaming transcripts, automated call scoring (0–100 with guardrail flags for invented prices or promised appointments), and a callback workflow board.
- **Knowledge & English on request (`/knowledge`):** Draft-vs-published editing for hours, services, policies, FAQs, spoken privacy disclosure, and opt-in `English on request`. Unanswered caller questions convert into FAQs in one click.
- **Business Partner & Approvals (`/console`):** `Business Partner` accounts can review calls, work follow-ups, and submit onboarding/knowledge proposals into `Console -> Approvals` so platform owners approve changes before anything touches a live line.
- **Documentation Hub (`/console/docs`) & Help Center (`/help`):** Zero-dependency XSS-safe Markdown-to-HTML rendering with instant HTML/Markdown toggle, Copy Markdown, Export standalone HTML, Print, and server-side role filtering by domain folder.

## Voice call flow and privacy

Audio flows directly between Twilio SIP and OpenAI Realtime (`gpt-realtime-2.1-mini`, caller transcription via `gpt-realtime-whisper`). The agent webhook verifies signatures, maps the called number (`X-Called-Number` SIP header, then `To`) to a tenant, enforces setup/live routing and spend limits, and connects a sideband WebSocket that persists text transcripts only (never audio).

- **Local call replay without a phone:** Run `npm run fake-openai -w apps/agent`, `npm run listen -w @vap/db`, and the agent with `OPENAI_API_BASE=http://127.0.0.1:3198/v1` and `OPENAI_REALTIME_URL=ws://127.0.0.1:3198/v1/realtime`, then run `npm run webhook:test -w apps/agent -- --to +16895881826`.
- **Privacy & retention:** Caller numbers are stored as last 4 digits only, tool inputs are masked, raw transcript text never goes to logs, and `apps/worker` purges expired call content after each tenant's retention window (90 days default) while retaining aggregate scores and costs. Live customer forwarding requires owner approval of the spoken privacy notice in the greeting (Gate H2).
