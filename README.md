# Voice Agent Platform

A minimal TypeScript service that accepts OpenAI Realtime SIP calls, injects a business profile and greets callers in Spanish. Prototype only; not deployed or live-call verified.

For the current local test setup (LastPass secrets, Tailscale Funnel, Twilio number via a TwiML Bin, port 3100) see [docs/local-test-setup.md](docs/local-test-setup.md). Running costs are tracked in [docs/costs.md](docs/costs.md).

## Run locally

Node.js 22+ and npm are required.

```sh
npm install
cp .env.example .env
npm run verify
npm run dev
```

The repository is an npm workspace (since iteration I0 of the call portal build):

| Folder | What it holds |
|---|---|
| `apps/agent/` | The voice agent service (this README's subject) |
| `apps/portal/` | The call portal (TanStack Start): sign-in, business switcher, and the live calls inbox |
| `apps/worker/` | Background jobs: scores each call after it ends (`npm run worker`) |
| `packages/scoring/` | Scoring rubric (versioned), code checks, AI reviewer (fake or OpenAI) |
| `packages/fake-realtime/` | Fake OpenAI Realtime replaying call fixtures, for tests and local runs |
| `packages/context/` | Business profile type and the prompt builder, shared by the agent and the portal |
| `packages/db/` | Postgres schema, migrations, seed and row-level security for the call portal |
| `docs/portal/PROGRESS.md` | Status of each call portal iteration |

`.env` stays at the repository root; the agent reads it from there. `npm run verify` starts the local database, typechecks and tests every workspace, then runs the portal browser tests (Playwright on the installed Google Chrome, against the test database on port 3310).

### Local database

Podman is required. The database runs in a `postgres:17` container bound to `127.0.0.1:5433`; settings are the `POSTGRES_*` lines in `.env.example` (local-only defaults apply when they are missing).

| Command | What it does |
|---|---|
| `npm run db:up` | Creates or starts the `vap-postgres` container and waits until it is ready |
| `npm run db:migrate` | Creates the `vap` database if needed and applies migrations in `packages/db/drizzle/` |
| `npm run db:seed` | Adds the Fumifaster and Demo businesses, their context v1 and price rates |
| `npm run db:reset` | Drops `vap`, then migrates and seeds it |
| `npm run db:generate` | Writes a new migration after a change to `packages/db/src/schema.ts` |

Every query runs through `withTenant()` (row-level security limits it to one business) or `withAdmin()` (platform admin only) from `@vap/db`. The tests use a separate `vap_test` database.

Set OPENAI_API_KEY and OPENAI_WEBHOOK_SECRET locally. Never commit credentials. The default model is gpt-realtime-2.1-mini; confirm model access in your API project.

1. Expose the app's port (default 3000) through an HTTPS development tunnel. This computer uses port 3100 and Tailscale Funnel.
2. In the OpenAI project, create a webhook for realtime.call.incoming at https://YOUR-HOST/webhooks/openai.
3. Configure a Twilio Elastic SIP trunk with origination URI sip:YOUR_OPENAI_PROJECT_ID@sip.api.openai.com;transport=tls and attach a test number. Enable secure trunking where required. Alternative used for the current test: a TwiML Bin that dials that SIP address, set as the number's "A call comes in" handler.
4. Call the test number; ask in Spanish about services and an unknown price.
5. Check GET /health and the server's event-status logs. Do not forward real customer calls yet.

See [OpenAI SIP guide](https://developers.openai.com/api/docs/guides/voice-sip?api=realtime), [Twilio SIP docs](https://www.twilio.com/docs/sip-trunking) and [server controls](https://developers.openai.com/api/docs/guides/voice-server-controls?api=realtime).

## Scope

Audio flows directly between the SIP carrier and OpenAI. The HTTP webhook verifies signatures, finds the business by the called number (`X-Called-Number` SIP header, then `To`), records the call in Postgres with the business's published context version, and accepts it with that version's instructions; unknown numbers are rejected. The sideband WebSocket stays open for the whole call: it sends the greeting, saves each agent line and each transcribed caller line to `transcript_lines` in order with a `pg_notify` on channel `call_events`, and marks the call ended when the socket closes. Only text is stored, never audio, and transcript text never goes to the logs. A sweeper marks calls abandoned if they stay live too long. Tools: the agent can be given tools per business (turned on in the context editor); each call to a tool is logged with masked arguments and shown in the transcript. Only a harmless test tool exists today. No lead collection, booking, pricing tools, audio recording or billing is implemented.

To watch a whole call locally without a phone: run `npm run fake-openai -w apps/agent` (a scripted stand-in for OpenAI), `npm run listen -w @vap/db` (prints notifications), and the agent with `OPENAI_API_BASE=http://127.0.0.1:3198/v1` and `OPENAI_REALTIME_URL=ws://127.0.0.1:3198/v1/realtime`, then send `npm run webhook:test -w apps/agent`. The example profile contains only public business information, pending owner confirmation. Set a different profile in code for other sandbox tests. Run npm run build and npm start for a long-lived host.

Duplicate webhook deliveries are ignored using the unique `calls.openai_call_id`; a delivery after a failed accept retries it. To try the webhook locally without a phone, run `npm run webhook:test -w apps/agent -- --to +16895881826`. Do not expose real customer information in logs. The business plan and operational documentation are maintained separately.

## Call portal (early)

The portal lives in `apps/portal` (TanStack Start, React, Better Auth). Status 2026-12-03: sign-in, the business switcher and the **calls inbox** work locally: a call list (Live / Today / All, with filters kept in the URL), the live transcript and the call details, side by side on a wide screen and one after another on a phone. The **business context editor** (`/context`) lets owners edit the profile, hours, services and answers to common questions (FAQs), turn questions the agent could not answer into FAQs from the gaps panel, preview the exact prompt and its size, see what changed, and publish a new version that the agent uses from its next call. The **follow-up board** (`/follow-ups`) lists calls that need a callback, from the inbox's "Send to follow-ups" or flagged by the scoring job, through To call back, In progress and Done this week. The **admin overview** (`/admin`, platform admins only) shows every business with today's calls, cost and average score, opens any business as admin (logged), edits price rates, shows system health and adds businesses.

1. Start and seed the database: `npm run db:up`, then `npm run db:reset` once.
2. Run `npm run dev -w apps/portal` and open http://127.0.0.1:3300.
3. Sign in with a seeded owner, `owner@fumifaster.test` or `owner@demo.test`, or as the platform admin, `admin@platform.test`, who also sees what each call costs.
   - **With a password (development only):** set `SEED_OWNER_PASSWORD` in `.env` (applied by `npm run db:reset`, or right away with `npm run db:set-password -- owner@fumifaster.test`), then use the password form. Production builds have password sign-in turned off.
   - **With an email link:** no email is sent in development; the link is printed in the portal's console. Open it in the same browser.
4. `/calls` is the inbox. New calls, status changes and transcript lines appear without reloading (Server-Sent Events fed by Postgres `LISTEN`); after a network drop or a portal restart the page reconnects and resumes after the last line it showed. Owners of several businesses switch with the menu in the header.
5. To watch a whole call without a phone, run the agent against the fake OpenAI helper (see *Scope* above) and send `npm run webhook:test -w apps/agent`.

Production: `npm run build -w apps/portal`, set `BETTER_AUTH_SECRET` and `PORTAL_URL`, then `npm start -w apps/portal`. It must run as one long-lived Node process, not serverless, because it holds the `LISTEN` connection and the open streams.

## After-call scoring (early)

When a call ends, the agent queues it in `score_jobs`; the worker (`npm run worker`) scores it 0–100 with rubric v1: an AI review (a **fake reviewer by default**, no AI cost) combined with code checks for invented prices, promised appointments, answer speed and tool errors. An invented price or a promised appointment caps the score at 40. The worker also saves the call's topic, a short summary and the questions the agent could not answer.

- In the inbox, a scored call shows its score, flags and each criterion with links to the transcript lines it is based on; owners can mark Agree or Disagree with a note.
- Re-score a call: `npm run score -w apps/worker -- <callId>` (queue) or add `--now`.
- Use a real model: set `SCORING_REVIEWER=openai` and `SCORING_MODEL` in `.env` (not tried yet; the owner chooses the model).

## Privacy (early)

- Only text is stored, never audio. The caller's number is stored as its last 4 digits; tool inputs are stored masked.
- **Retention:** call content (transcripts, tool inputs, summaries) is deleted after each business's retention period, 90 days by default (`tenants.retention_days`); costs and score numbers are kept. The worker runs it every 6 hours; `npm run retention -w apps/worker` runs it now.
- **Greeting disclosure:** set "Privacy notice in the greeting" in the context editor once the privacy notice (aviso de privacidad) is published. No real customer calls before that sign-off (gate H2).
- Platform admin views of a business and its calls are written to `admin_audit`.
