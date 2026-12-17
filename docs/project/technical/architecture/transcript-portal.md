---
aliases: [call portal, transcript portal, live call monitor, business context portal, voice agent dashboard, TanStack Start portal]
status: plan
reviewed: 2026-12-02
---

# Voice agent call portal — plan

**One-line:** Plan for a multi-tenant TanStack Start portal, backed by PostgreSQL, that stores each business's agent context and shows text transcripts live while calls are in progress.

**Up:** [Project map](../../README.md). This plan builds on the current call flow in [Infrastructure](../infrastructure/README.md) and the code repository's runbook `~/Projects/Apps/voice-agent-platform/docs/local-test-setup.md`.

**Historical design.** For the implementation as of 2026-12-17, see [features and production verification](../production-readiness.md). The status and examples below describe the original plan.

**Status (2026-12-02):** **Planned.** Nothing below is implemented. The current agent ([code repository](https://github.com/Yeshua933/Voice-agent-platform)) keeps no call data, reads business context from code (`src/businesses/fumifaster.ts`) and closes its connection to OpenAI right after the greeting.

> **Scope note:** the vault roadmap says "no dashboard" for the first demo. This portal belongs to roadmap phases 3–4 (persistence and monitoring). Build it after the first live test call succeeds, or accept the scope change explicitly.

## What the portal does

1. **Business context:** each business (tenant) edits its profile — hours, services, area, FAQs, rules the agent must follow. The agent loads this from Postgres when a call arrives, instead of from code.
2. **Live monitoring:** an operator opens the portal and watches a call's transcript appear line by line while the caller is still talking.
3. **Call history:** every finished call keeps its transcript, duration, outcome and the exact context version the agent used.
4. **Multi-tenant:** one database serves many businesses; a user only ever sees their own business's data. You (platform admin) can see all of them.
5. **Cost, tools and score:** what each part of a call costs to run (live, turn by turn), every tool the agent calls, and a 0–100 quality score after the call ends. Details: [Call cost, tool calls and scoring](call-measurement.md).

**Text only, no audio.** The platform never records or stores call audio. It stores two kinds of text:

- **Agent lines:** the text of what the agent said, which OpenAI produces alongside the agent's speech.
- **Caller lines:** text from a separate speech-to-text pass that OpenAI runs on the caller's audio. That pass is separate from the voice model, so a caller line can occasionally differ from what the agent actually understood. The UI labels caller lines as "transcribed."

Twilio call recording stays off. The current TwiML Bin `<Dial>` does not record unless told to.

## Answer: how does "real time" work if not a webhook?

A webhook is a one-off HTTP request from one server to another. It cannot push updates into an open browser tab. Real-time here needs **two hops**, each with its own technology:

| Hop | Technology | Why |
|---|---|---|
| OpenAI → agent | **WebSocket** (the "sideband" connection the agent already opens) | OpenAI streams transcript events over it during the call. Today it closes after the greeting; it must stay open for the whole call. |
| Agent → Postgres | Plain inserts + `pg_notify` | Each finished sentence becomes a row. `NOTIFY` tells listeners "call X has a new line." |
| Postgres → portal server | **`LISTEN`** on one dedicated connection | Postgres pushes the notification; no polling. |
| Portal server → browser | **Server-Sent Events (SSE)** | One-way stream from server to browser over normal HTTP. Built into browsers (`EventSource`), auto-reconnects, served from a TanStack Start server route. |

**Why SSE instead of a browser WebSocket:** data only flows one way (server → operator). SSE is simpler, needs no extra server, and reconnects on its own. Switch to WebSockets only if operators later need to send things back mid-call (for example "take over the call").

**Why `LISTEN/NOTIFY` instead of Redis or a hosted service (Pusher, Ably, Supabase Realtime):** one Postgres already exists, and the volume is small (a few calls at once). Revisit when there are many portal servers or hundreds of concurrent calls.

Two rules make this reliable:

- **NOTIFY is a doorbell, not the data.** Messages are lost if nobody is listening and are capped at 8 KB. Send only `{tenant_id, call_id, seq}`; the browser data always comes from the table.
- **Catch-up on reconnect.** Each transcript line has a per-call sequence number. The browser sends the last one it saw (`Last-Event-ID`); the server first sends every row after it, then streams live.

### Live transcript flow (planned)

```mermaid
sequenceDiagram
    autonumber
    participant Caller
    participant OpenAI as OpenAI Realtime
    participant Agent as Voice agent
    participant DB as Postgres
    participant Portal as Portal (TanStack Start)
    participant Op as Operator browser
    Caller->>OpenAI: Speaks (audio via Twilio SIP)
    OpenAI->>Agent: Webhook realtime.call.incoming
    Agent->>DB: Look up tenant by called number, load context
    Agent->>DB: INSERT call (status live)
    Agent->>OpenAI: Accept with tenant instructions
    Agent->>OpenAI: Open sideband WebSocket (kept open)
    Op->>Portal: Open call page (EventSource)
    Portal->>DB: Send rows after last seq, then LISTEN
    loop Each finished sentence
        OpenAI-->>Agent: Transcript event (caller or agent)
        Agent->>DB: INSERT transcript line + pg_notify
        DB-->>Portal: NOTIFY call_id, seq
        Portal->>DB: SELECT new rows (tenant checked)
        Portal-->>Op: SSE event, line appears
    end
    OpenAI-->>Agent: Socket closes (call ended)
    Agent->>DB: UPDATE call ended, duration, outcome
```

Editable source: [transcript-portal-flow.mmd](transcript-portal-flow.mmd). Everything in this diagram is planned; only the webhook, accept and greeting exist today.

## Architecture

The plan reuses LC Portal's libraries (TanStack Query, Table, Form, Drizzle, shadcn/ui, Zod) but runs them on TanStack Start instead of Next.js. It drops what only made sense at Aeroflow (SQL Server stored procedures, Okta, Nx, AWS Fargate).

```mermaid
flowchart LR
    subgraph Phone["Phone side (exists)"]
        C[Caller] --> T[Twilio number]
        T --> O[OpenAI Realtime]
    end
    subgraph Repo["voice-agent-platform repo (planned monorepo)"]
        A[apps/agent<br/>Node webhook + sideband]
        P[apps/portal<br/>TanStack Start]
        D[packages/db<br/>Drizzle schema + migrations]
    end
    O -- webhook + WebSocket --> A
    A -- writes, NOTIFY --> PG[(PostgreSQL)]
    P -- reads, LISTEN --> PG
    D -. shared types .-> A
    D -. shared types .-> P
    P -- SSE --> B[Operator browser]
```

Editable source: [transcript-portal-architecture.mmd](transcript-portal-architecture.mmd).

### Stack (compared with LC Portal)

This table shows each layer, what LC Portal uses, and what this portal will use.

| Layer | LC Portal | This portal | Note |
|---|---|---|---|
| Framework | Next.js 16 App Router, React Server Components | **TanStack Start 1.x** (TanStack Router + server functions + server routes, built on Vite) | See [Framework choice](#framework-choice) |
| Data fetching / tables / forms | TanStack Query v5, Table v8, Form v1 | Same | Query for the call list, Table for history, Form for the context editor |
| Validation | Zod | Same | Shared schemas between agent and portal; also validates URL search params (filters) |
| Database | Postgres (Drizzle) + SQL Server SPs | **Postgres only**, Drizzle ORM | No legacy system of record here |
| UI kit | Radix + shadcn/ui + Tailwind | shadcn/ui + Tailwind | |
| Auth | NextAuth + Okta | **Better Auth** with its organization plugin, email magic link or Google | Organizations, members, roles and invites map directly to tenants; Okta is overkill for small businesses |
| Repo layout | Nx monorepo | **npm workspaces** monorepo | Nx not needed for two apps |
| Local DB | Docker | **Podman** container `postgres:17` | Podman is installed; Docker is not |
| Observability | Datadog + Sentry | pino logs (no transcript text in logs) | Add hosted tools later |

### Framework choice

**Decision (proposed 2026-12-02): TanStack Start**, gated by a one-day spike (build step 2). If the spike fails, fall back to Next.js. Everything else in the stack stays the same.

Why it fits this app better than Next.js:

- **The app is a live, logged-in dashboard.** It has no public pages and no SEO, and the important screens (live list, streaming transcript) run in the browser anyway. React Server Components, Next.js's main strength, add little here and bring caching rules to learn (LC Portal's docs record a `unstable_cache` date bug, for example).
- **TanStack Router keeps filters in the URL with types.** Status, date and search filters on the call list are typed, validated search params, so links to a filtered view just work.
- **One family of libraries.** Router, Query, Table and Form come from the same project and are designed to work together.
- **Server routes return standard web `Response` objects.** A streamed `Response` is all SSE needs.

Risks, and how the plan handles them:

- **It is young.** TanStack Start 1.0 went stable on 2026-10-13, so there are fewer guides and examples than for Next.js. The spike proves the risky part (SSE + Postgres `LISTEN` + login) before any screens are built.
- **You know Next.js from work.** The TanStack Query, Table and Form patterns carry over unchanged; only routing and data loading differ.

Options considered and not chosen:

This table lists the other frameworks considered and why each was set aside.

| Option | Why not |
|---|---|
| Next.js 16 (LC Portal stack) | Solid fallback. More complexity than this dashboard needs. |
| React Router v7 (formerly Remix) | Works, but offers nothing here that TanStack Start doesn't, and leaves the TanStack family |
| Hono API + plain Vite React app | Simplest server, but login, routing and server data loading would all be wired by hand |
| SvelteKit | Drops React, shadcn/ui and the TanStack libraries you already use |

**Hosting constraint for any choice:** the portal must run as a long-lived Node server (on this machine, a VPS or a container), not as serverless functions. SSE streams and the `LISTEN` connection stay open for minutes, which serverless platforms cut off.

## Multi-tenancy

- Every table that holds business data has a `tenant_id` column.
- **The tenant is decided by the number that was called**, read from the SIP `To` header in the `realtime.call.incoming` webhook and matched against `phone_numbers`. Never trust anything the caller says or sends.
- **Postgres Row-Level Security (RLS)** is the backstop: each request runs `SET LOCAL app.tenant_id = …` inside a transaction, and policies only return matching rows. A forgotten `WHERE` clause then returns nothing instead of another tenant's data.
- The SSE endpoint checks the user's membership for the call's tenant before streaming, and re-checks on every reconnect.

### Data model (planned)

```mermaid
erDiagram
    tenants ||--o{ phone_numbers : "owns"
    tenants ||--o{ context_versions : "has"
    tenants ||--o{ memberships : "grants"
    users ||--o{ memberships : "holds"
    tenants ||--o{ calls : "receives"
    context_versions ||--o{ calls : "used by"
    calls ||--o{ transcript_lines : "contains"
    calls ||--o{ call_events : "logs"
    tenants { uuid id text name text slug text timezone }
    phone_numbers { text e164 uuid tenant_id bool active }
    context_versions { uuid id uuid tenant_id int version jsonb profile text instructions bool published }
    users { uuid id text email }
    memberships { uuid user_id uuid tenant_id text role }
    calls { uuid id uuid tenant_id text openai_call_id text status timestamptz started_at timestamptz ended_at text caller_masked uuid context_version_id text outcome }
    transcript_lines { uuid call_id uuid tenant_id int seq text speaker text text timestamptz at }
    call_events { uuid call_id uuid tenant_id text type jsonb data timestamptz at }
```

Editable source: [transcript-portal-erd.mmd](transcript-portal-erd.mmd).

Key choices:

- **Users and memberships come from Better Auth.** Its organization plugin creates its own `user`, `organization`, `member` and `invitation` tables. `tenants.id` is the Better Auth organization ID, so the diagram's `users` and `memberships` boxes are those tables.
- **No audio columns or files anywhere.** `transcript_lines.text` is the only call content stored. `speaker` is `caller` or `agent`; caller lines also keep a `source = 'transcription'` flag for the "transcribed" label.
- **`context_versions` is append-only.** Editing creates a new version; publishing makes it live. Each call records which version it used, so you can tell why the agent said something last Tuesday.
- **`calls.openai_call_id` is unique.** That replaces the in-memory `CallRegistry` with durable de-duplication (the README already flags this as needed).
- **`caller_masked`** stores only the last 4 digits until the privacy notice is in place (see [Privacy](#privacy-and-safety)).
- **`call_events`** keeps non-text events (accepted, greeting sent, error, hang-up) for debugging, without raw payloads.
- **Cost, tool call and score tables** (`cost_lines`, `price_rates`, `tool_calls`, `call_scores`, `call_ratings`) are defined in [Call cost, tool calls and scoring](call-measurement.md#data-model-additions).

## Recommended UI

**Decision (2026-12-02): two main screens, A + B, with D on phones.**

- **Calls inbox (A):** a three-pane "live inbox", the pattern used by support tools such as Intercom or Front. It is for *understanding* a call: live transcript, tool calls, score and cost.
- **Follow-up board (B):** a board with columns To call back → In progress → Done. It is for *acting* on calls: who needs a callback, who is on it, notes.
- **Phone layout (D):** the inbox becomes list → transcript → details; the board becomes one grouped list.

The two screens don't repeat each other: each fact lives on one of them, and the other links to it. The split, the chosen wireframes (with cost, tool calls and score), the other options considered and the follow-up workflow are in [UI layout options](../../design/portal-ui-options.md#chosen-layout).

```mermaid
flowchart LR
    L["Left: call list<br/>LIVE calls on top with pulsing dot<br/>then today, then older<br/>filter by status / date"] --> M["Middle: transcript<br/>chat bubbles: Caller vs Agent<br/>auto-scroll while live<br/>'jump to latest' when scrolled up"]
    M --> R["Right: call details<br/>number (masked), duration timer<br/>context version used<br/>outcome, summary, events"]
```

Editable source: [transcript-portal-ui.mmd](../../design/portal-ui.mmd). Low-fidelity layout, not a final design.

Pages:

| Route | Purpose |
|---|---|
| `/` → `/calls` | Calls inbox (A), the main screen |
| `/calls/$callId` | Same layout with one call selected; shareable link |
| `/follow-ups` | Follow-up board (B); `?card=<callId>` opens the drawer |
| `/context` | Business context editor: form sections (profile, hours, services, FAQs, rules), draft vs published, version history with diff, "preview instructions" showing the exact prompt the agent will get |
| `/numbers` | Phone numbers mapped to this business (admin only) |
| `/settings/team` | Invite users, set roles (owner, viewer) |
| `/admin/tenants` | Platform admin only: all businesses, cost and score, view as admin, add a business |
| `/admin/rates` | Platform admin only: price table and monthly cost by business |
| `/admin/health` | Platform admin only: agent status, errors, stuck calls, scoring backlog |

On a phone the panes collapse into list → transcript, with details in a slide-over sheet. Business owners will mostly check from their phone.

Later, not in the first build: a small stats strip above the call list (calls today, minutes, average score, unanswered questions).

### Business context editor (improvement loop)

**Planned.** Where a business keeps the facts and rules the agent uses, and where calls the agent handled badly turn into better answers. Wireframe: [context editor](../../design/portal-ui-options.md#business-context-editor-improvement-loop).

What it does:

1. **Edit by section:** profile, hours, services, service area, FAQs, rules (things the agent must never do) and, from roadmap phase 3, which tools are turned on. Each section is a TanStack Form with Zod checks.
2. **Draft, then publish.** Saving creates a draft version; **Publish** makes it the one the agent loads on the next call. Calls already in progress keep the version they started with. Going back to an older version publishes a copy of it as a new version, so history is never rewritten.
3. **See exactly what the agent gets.** A preview shows the full instructions, built by the same code the agent uses (shared from `packages/`), plus a diff against the published version.
4. **See what it costs.** The preview shows the instructions' approximate size in tokens. The agent re-reads them on every turn, so a longer context raises the cost of every call ([why](call-measurement.md#the-parts-of-a-call-and-where-each-cost-comes-from)).
5. **Fix gaps from real calls.** A panel lists questions the agent couldn't answer, grouped and counted, each linked to its calls. **Add to section** opens the right section with the question filled in; publishing marks the gap as resolved by that version.

Who can use it: owners edit and publish; viewers read; the platform admin can do both for any business. Every publish records who did it and when.

Later: try a draft by text chat before publishing it.

### Platform admin overview (you only)

**Planned.** Your view across every business: is each one working, what is it costing, and how good are its calls. Wireframe: [admin overview](../../design/portal-ui-options.md#platform-admin-overview-you-only).

What it does:

1. **All businesses in one table:** live calls, calls and minutes today, cost today, cost per call, average score, open follow-ups and context status (published or draft). Sorting by cost or score finds problems fast.
2. **View as admin:** opening a business shows its portal with a banner saying you are viewing as admin. Every admin view of a call is logged, because it means reading a customer's transcript.
3. **Add a business:** create the tenant, attach a phone number, write the first context version and invite the owner by email.
4. **Costs and rates** (`/admin/rates`): edit the price table with the date each rate takes effect, see monthly cost by business including number fees, and set a daily spend alert per business.
5. **Health** (`/admin/health`): agent up or down, webhook and socket errors, calls stuck in `live`, and how many calls are waiting to be scored.

How access works: "platform admin" is a flag on your user, not a membership in a business. Admin pages use a separate database role that row-level security allows to read across businesses; tenant pages never use it.

## Changes needed in the agent

The current agent cannot feed this portal yet. Required changes:

1. **Keep the sideband WebSocket open for the whole call.** Today `RealtimeService.greet` closes it after `response.done`.
2. **Turn on caller transcription.** Add input transcription to the session settings on accept (OpenAI Realtime `audio.input.transcription` with a transcription model). Without it, only the agent's side has text.
3. **Handle transcript events:** caller lines from `conversation.item.input_audio_transcription.completed`; agent lines from `response.output_audio_transcript.done`. Write one row per finished sentence; stream partial "typing" text later if wanted. Confirm exact event names against the current OpenAI docs when implementing.
4. **Look up tenant and context from Postgres** by the called number, replacing the hard-coded `fumifaster` import.
5. **Write the call row first, then accept.** On the unique `openai_call_id` conflict, skip (duplicate webhook).
6. **Mark the call ended** when the socket closes, and mark calls stuck in `live` for over N minutes as `abandoned` (agent crash safety).
7. **Record usage for cost:** store the token and duration counts from each `response.done` and caller transcription event as cost lines ([how](call-measurement.md#how-a-cost-is-calculated)).
8. **Log tool calls** once tools exist, and queue the scoring job when the call ends ([how](call-measurement.md#scoring-at-the-end-of-a-call)).

## Privacy and safety

No audio is recorded, but a text transcript of what a caller said is still personal data: callers say their names, addresses and phone numbers. Storing it changes the project's current rule ("do not log transcripts, caller identities"). Before storing **real** caller data:

- Publish a privacy notice (*aviso de privacidad*, required in Mexico by the LFPDPPP law) and add a short disclosure to the greeting. Word it as transcription, not recording, since no audio is kept, for example: "Esta llamada es atendida por un asistente virtual y se guarda una transcripción en texto."
- Set a retention period (proposal: 90 days for transcripts, then delete) and a nightly delete job.
- Keep transcript text out of application logs; logs carry only IDs.
- Restrict access with roles; record who viewed a call if a business asks for it.
- Until then, use only test calls from your own phone.

## Build order

Each step is one pull request with its own check. Estimates are rough guesses, not measured. For building with an agent loop, the same work is split into 18 self-checking iterations with gates in [Iterations for an agent loop](../history/portal-iterations.md).

| # | Step | Done when | Est. |
|---|---|---|---|
| 1 | Convert repo to npm workspaces: `apps/agent` (move current code), `apps/portal`, `packages/db` | Existing tests still pass from the new path | 0.5 day |
| 2 | **Framework spike:** bare TanStack Start app with Better Auth login, one server route that streams SSE from a Postgres `LISTEN`, run as a Node server | Running `NOTIFY` in `psql` shows up in a logged-in browser within ~1 s; reconnect works after a server restart. If not, switch to Next.js before step 6 | 1 day |
| 3 | Postgres in Podman, Drizzle schema, migrations, RLS policies, seed Fumifaster tenant + number + context v1 | `npm run db:migrate && npm run db:seed` works; RLS test proves tenant A cannot read tenant B | 1 day |
| 4 | Agent reads tenant + context from DB, writes `calls` row, durable de-dup | A test call creates one `calls` row with the right tenant and context version | 1 day |
| 5 | Agent keeps sideband open, enables caller transcription, writes `transcript_lines` + `pg_notify` | A test call produces ordered caller and agent text lines in the DB, and no audio anywhere | 1–2 days |
| 6 | Portal skeleton: TanStack Start, Better Auth organizations, shadcn layout, `/calls` history with TanStack Query/Table and typed URL filters | Logged-in owner sees only their calls | 1–2 days |
| 7 | Live: `LISTEN` connection, SSE route with catch-up, transcript pane auto-scroll | Two browsers watch the same call update within ~1 s; a reload mid-call shows no gaps or duplicates | 1–2 days |
| 8 | [Context editor](#business-context-editor-improvement-loop): sections, draft and publish, versions, instructions preview with size; agent picks up the newly published version on the next call | Changing hours in the portal changes the agent's answer on the next call | 1–2 days |
| 9 | Privacy items above, retention job, stuck-call cleanup | Checklist signed off before any real customer call | 0.5–1 day |
| 10–13 | Cost capture, live cost, scoring job, tool call log | See [Call cost, tool calls and scoring — build steps](call-measurement.md#build-steps). Cost capture can start right after step 5, since it reads the same events | 4.5–6 days |
| 14 | [Admin overview](#platform-admin-overview-you-only): all-business table, view as admin with audit log, add a business, rates page, health page | You can add a second test business, see both side by side with cost and score, and every admin view is logged | 2 days |
| 15 | Gaps panel in the context editor, fed by the scoring job (step 12) | A test question the agent can't answer shows up in the panel; adding the answer and publishing marks it resolved | 1 day |
| 16 | Follow-up board (B): columns, drawer, assign, note, drag and drop plus Start/Done buttons, phone list; "Send to follow-ups" in the inbox. Can start after step 7; the "why it's here" summary fills in once step 12 exists | A test call sent to follow-ups appears in To call back on another open browser, moves to Done, and the inbox shows the new status | 1.5–2 days |

## Open decisions

- **Hosting:** portal and agent on this Fedora machine behind Tailscale for now, or move both to one small VPS (for example Lightsail) with managed Postgres? Recommendation: local first, VPS when the pilot goes live.
- **Framework:** TanStack Start (recommended) or Next.js. The spike in step 2 settles it either way.
- **Login method:** decided 2026-12-02 — email magic link; during development the link is printed to the server console. A real email sender (such as Resend) is needed before other people log in.
- **Summary per call:** generate a short summary after hang-up, in the same background job as the score (adds a small cost per call; off the live path).
- **Cost visibility and scoring model:** decided 2026-12-02, see [decisions on measurement](call-measurement.md#open-decisions).
- **Portal language:** decided 2026-12-02 — English for now, with every visible string in one messages file per screen so a Spanish translation can be added later.
