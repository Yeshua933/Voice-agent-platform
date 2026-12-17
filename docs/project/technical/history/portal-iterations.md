---
aliases: [portal iterations, implementation iterations, agent loop, iteration plan, portal build loop, ralph loop]
status: plan
reviewed: 2026-12-02
---

# Voice agent call portal — iterations for an agent loop

**One-line:** The call portal plan split into 20 small iterations, each one pull request that an agent can pick up, build, check and hand back, looping until every iteration is done; the app is built first and automated tests are batched at the end.

**Up:** [Call portal plan](../architecture/transcript-portal.md). That note says *what* to build and why; this one says *in what order* and *how an agent proves each piece works*. Cost, tools and scoring details: [Call cost, tool calls and scoring](../architecture/call-measurement.md). Screens: [UI layout options](../../design/portal-ui-options.md#chosen-layout).

**Historical design.** For the implementation as of 2026-12-17, see [features and production verification](../production-readiness.md). The status and examples below describe the original plan.

**Status (2026-12-02):** **In progress.** I0 is merged; I1 is in review. Progress is tracked in the code repository, not here (see [Progress tracker](#progress-tracker)).

**Order change (decided 2026-12-02): build first, test last.** Get the app up and working before writing automated tests. Every iteration is checked with a quick **smoke check** (start it and see it work once), and all new automated tests, including the fake OpenAI server (I2), move to milestone [M7 Test batch](#m7--test-batch-last). Details: [Build first, test last](#build-first-test-last).

## How the loop works

One run of the agent does **one iteration** and stops. You review and merge its pull request; the next run picks the next iteration. The loop pauses by itself at **gates**: a decision only you can make, a real phone call, or the privacy sign-off.

```mermaid
stateDiagram-v2
    [*] --> todo
    todo --> in_progress: agent picks it (deps done, gates clear)
    in_progress --> in_review: checks pass, PR opened
    in_progress --> blocked: checks still failing after 3 tries
    blocked --> in_progress: you unblock it
    in_review --> in_progress: you ask for changes
    in_review --> done: you merge the PR
    done --> [*]
```

Editable source: [iteration-lifecycle.mmd](iteration-lifecycle.mmd). Alt text: an iteration moves from todo to in progress, then to in review when its checks pass or to blocked after three failed fix attempts, and becomes done when you merge its pull request.

### Build first, test last

Decided 2026-12-02 by the owner: get the app working end to end first; write automated tests at the end, when the code has stopped moving.

- **During M1–M6**, an iteration is done when `npm run verify` still passes (typecheck plus the tests that already exist) and its **smoke check** works: the agent or portal starts and the new feature works once, checked by hand with `curl`, a script, or the built-in browser. The smoke checks are listed in [Smoke checks](#smoke-checks-during-the-build). Do not write new automated tests in these iterations.
- **Each card's "Done when" list is kept** as the specification for the tests written in [M7](#m7--test-batch-last). The tests already written in I1 (tenant isolation) stay and keep running.
- **The real phone call (H1) becomes the main proof** that the agent side works, because the fake OpenAI server (I2) is now built last. A smoke check that needs OpenAI is done by the owner at H1, not by the agent.
- **Risk accepted:** bugs are found later and may need rework across several iterations. Tenant isolation is already tested, which covers the most serious risk.

```mermaid
flowchart LR
    B[M1–M6 build<br/>typecheck + smoke check] --> H[H1 real call<br/>owner]
    H --> T[M7 test batch<br/>fake OpenAI, agent tests,<br/>browser tests]
    T --> P[H2 privacy sign-off]
```

Editable source: [iterations-build-then-test.mmd](iterations-build-then-test.mmd). Alt text: the build milestones are checked by typecheck and smoke checks, the owner's real call follows, then the test batch, then the privacy sign-off. All planned.

## Loop protocol (for the agent)

Read this whole section at the start of every run. These rules override anything an iteration card seems to imply.

### Each run

1. **Read the tracker.** Fetch `origin/main` and read `docs/portal/PROGRESS.md` in the code repository. Before I0 is merged it does not exist: then the next iteration is I0.
2. **Wait if a review is pending.** If any iteration is `in_review`, check its pull request. Merged → set it to `done` as the first change of this run's branch. Still open → report "waiting for review: <PR link>" and stop without changing anything.
3. **Pick the next iteration:** the first `todo` row, in table order, whose dependencies are all `done` and whose gates are cleared. If a gate blocks it, report the gate and what you need from the owner, then stop. If every row is `done`, report that the loop is finished and stop the loop.
4. **Prepare the worktree.** Use the one agent worktree, never the main folder:

   ```bash
   git -C ~/Projects/Apps/voice-agent-platform worktree list
   git -C ~/Projects/Apps/voice-agent-platform worktree add --detach ~/Projects/.worktrees/Voice-agent-platform origin/main   # only if missing
   git -C ~/Projects/.worktrees/Voice-agent-platform status --short   # must be empty; otherwise stop and ask
   git -C ~/Projects/.worktrees/Voice-agent-platform fetch origin
   git -C ~/Projects/.worktrees/Voice-agent-platform switch -c portal/<id>-<slug> origin/main
   ```

5. **Build only that iteration's scope.** Follow its card. If the card is wrong or impossible, do the smallest sensible thing and record it under **Plan deviations** in the pull request and the tracker notes. Never change a decision recorded in the vault on your own.
6. **Run the checks:** `npm run verify` plus the iteration's [smoke check](#smoke-checks-during-the-build); in M7, every check on the card. All must pass. Do not write new automated tests before M7. If something fails, fix and re-run, at most **3 attempts**; then set the row to `blocked` with what failed, open a **draft** pull request, and stop.
7. **Record it.** Set the row to `in_review` with the PR link, date and short notes. Add a line under `## Unreleased` in `CHANGELOG.md`.
8. **Publish.** Commit, push, and open a ready pull request whose body lists: what changed, the checks run with their results, plan deviations, and anything the owner must do. The repository belongs to the owner's personal GitHub account, so pass its token to `gh` without switching accounts:

   ```bash
   GH_TOKEN="$(gh auth token --user Yeshua933)" gh pr create --fill-first --base main
   ```

9. **Stop.** Leave the worktree clean. One iteration per run.

### Always

- **No secrets in git.** Real keys stay in LastPass and `.env`. Tests use made-up keys and the fake server.
- **No real caller data.** Fixtures are synthetic; the H1 recording is reviewed and anonymized by the owner before it is committed.
- **No phone calls, no spending.** Only the owner makes calls and runs the real AI review (H1, D4).
- **No audio** is stored anywhere ([why](../architecture/transcript-portal.md#what-the-portal-does)).
- **Git safety:** never `checkout`, `stash`, `reset` or `rebase` in `~/Projects/Apps/voice-agent-platform`; never commit changes you did not make.
- **Vault notes** are changed only through the vault's own process (`~/Projects/Documentation/AGENTS.md`), at milestone ends, never in the middle of an iteration.

### Starting the loop

In Claude Code, from any folder on this machine, the owner starts it with:

```text
/loop Work the voice agent portal build: follow "Loop protocol (for the agent)" in ~/Projects/Documentation/SyncedProjects/voice-agent-platform/portal/iterations.md. Do exactly one iteration per run, then stop. If waiting for a review or a gate, say so and check again later.
```

Without an interval, `/loop` paces itself; while it waits for a review it should check back rarely (every 30–60 minutes). Any other agent can run the same instruction once per iteration.

## Gates (owner only)

These are the points where the loop stops until you act. Each has a default the agent may use if you've written "use default" in the tracker's Gates table.

**Decided 2026-12-02:** D1–D4 use their defaults; the [tracker template](#progress-tracker) already records this, so the loop does not stop at them. For D4 this means the scoring job is built and tested with a fake reviewer and a configurable model; you still pick the real model after trying it on test calls. H1, H2 and R have no default and stay with you.

| ID | Gate | Needed before | Default if you say "use default" |
|---|---|---|---|
| D1 | Login method | I6 | Email magic link; in development the link is printed to the server console, so no email service is needed yet |
| D2 | Portal language | I7 | English now, with every visible string in one messages file per screen so Spanish is a translation later |
| D3 | Do businesses see cost? | I10 | No: admin only; businesses see minutes |
| D4 | Model for the AI review | I11 real run (tests use a fake) | A low-cost text model on the existing OpenAI account, chosen by you after trying 10–20 test calls |
| H1 | Real test call through the new agent, and a recorded event file | M2 end; recommended before I8 | None: you make the call, check the rows in Postgres, and approve the anonymized recording |
| H2 | Privacy sign-off: notice published, greeting disclosure, retention set | Any real customer call (after I19) | None |
| R | Pull request review and merge | Every iteration | None |

## Milestones and dependencies

The diagram shows which iterations must be merged before others can start; the gates sit where the loop pauses.

```mermaid
flowchart LR
    subgraph M1["M1 Foundation"]
        I0[I0 Workspace] --> I1[I1 Database]
    end
    subgraph M2["M2 Agent records calls"]
        I3[I3 Tenant + context] --> I4[I4 Transcript]
        I4 --> I5[I5 Cost capture]
    end
    subgraph M3["M3 Live inbox"]
        I6[I6 Spike] --> I7[I7 Portal shell]
        I7 --> I8[I8 Live inbox]
    end
    subgraph M4["M4 Measure"]
        I9[I9 Context editor]
        I10[I10 Live cost UI]
        I11[I11 Scoring job] --> I12[I12 Score UI]
    end
    subgraph M5["M5 Work and admin"]
        I13[I13 Follow-up board]
        I14[I14 Admin overview]
        I15[I15 Gaps panel]
    end
    subgraph M6["M6 Tools and privacy"]
        I16[I16 Tool calls]
        I17[I17 Privacy]
    end
    I1 --> I3
    I1 --> I6
    I4 --> I8
    I7 --> I9
    I3 --> I9
    I5 --> I10
    I8 --> I10
    I4 --> I11
    I8 --> I12
    I8 --> I13
    I10 --> I14
    I11 --> I15
    I9 --> I15
    I8 --> I16
    I12 --> I17
    I5 -. H1 real call .-> I8
    subgraph M7["M7 Test batch"]
        I2[I2 Fake OpenAI] --> I18[I18 Agent tests]
        I2 --> I19[I19 Browser tests]
    end
    I17 --> I2
    I19 -. H2 privacy sign-off .-> Live[Real customer calls]
```

Editable source: [iterations-dependencies.mmd](iterations-dependencies.mmd). Alt text: seven milestones from foundation to the test batch; arrows show which iteration must be merged before the next can start, with the real-call gate H1 before the live inbox, the fake OpenAI server and all automated tests last, and the privacy gate H2 before real customer calls.

## Iterations

Every card has the same parts: **Goal**, **Depends on**, **Gate**, **Scope**, **Tasks**, **Done when** and **Out of scope**. Since 2026-12-02, **Done when** in M1–M6 is the specification for the tests written in M7; while building, the [smoke check](#smoke-checks-during-the-build) decides. Estimates are rough guesses of agent working time, not measured. "Plan" links point to the design detail.

### Smoke checks during the build

This table lists the quick check that closes each build iteration. "Browser" means the built-in browser, checked by hand with a screenshot in the pull request.

| ID | Smoke check |
|---|---|
| I0 | `npm run verify`; agent `/health` returns ok (done) |
| I1 | `npm run db:reset` works; existing isolation test passes (done) |
| I3 | A signed test webhook for the seeded number creates one `calls` row with the right tenant and context version; the same webhook again adds none; an unknown number adds none (the accept call to OpenAI may fail with a fake key) |
| I4 | A script plays a few caller and agent events through the agent's handlers into Postgres; rows are in order and a `psql` `LISTEN` session prints one notification per line |
| I5 | The same script with `usage` numbers; the call's total equals a hand calculation in the pull request |
| I6 | Browser: log in with the console magic link; a `NOTIFY` from `psql` appears on the page; it reconnects after a server restart |
| I7 | Browser: a Fumifaster user sees Fumifaster calls only; filters survive a reload; usable at 375 px |
| I8 | Browser: lines inserted by the I4 script appear live in two windows; reload mid-call shows no gaps |
| I9 | Browser: publish new hours; the next test webhook loads the new version |
| I10 | Browser: running total rises as the script adds usage; a business user sees no dollar amounts |
| I11 | Run the job on an ended call with the fake reviewer; a score row appears |
| I12 | Browser: the score and its evidence links show; a rating saves |
| I13 | Browser: send a call to follow-ups, move it to Done, see the status in the inbox |
| I14 | Browser: admin sees both businesses; an owner gets "not found" on `/admin` |
| I15 | Browser: a seeded unanswered question shows and resolves after publishing |
| I16 | Script: the test tool runs, its row is stored with masked arguments, a turned-off tool is refused |
| I17 | Run the retention job on backdated rows; only expired text is deleted |

### M1 — Foundation

#### I0 — Workspace, verify command and tracker

- **Goal:** one repository with three parts and one command that proves everything still works.
- **Depends on:** none. **Gate:** none. **Est.:** 0.5 day.
- **Scope:** repository root, `apps/agent/` (moved code), `packages/db/` (empty package), `docs/portal/PROGRESS.md`.
- **Tasks:**
  1. Convert to npm workspaces. Move `src/` and `test/` into `apps/agent/` without changing behavior.
  2. Add root scripts: `verify` (typecheck + tests in every workspace), `test`, `check`.
  3. Create `docs/portal/PROGRESS.md` from the [tracker template](#progress-tracker), with I0 set to `in_review`.
- **Done when:** `npm install && npm run verify` passes; the 3 existing tests pass from `apps/agent`; `npm run dev -w apps/agent` still starts and `GET /health` returns `{"status":"ok"}` with a made-up `.env`.
- **Out of scope:** the database, any new behavior.

#### I1 — Local Postgres, schema and row-level security

- **Goal:** the full data model in Postgres, with each business's data walled off from the others.
- **Depends on:** I0. **Gate:** none. **Est.:** 1 day. **Plan:** [data model](../architecture/transcript-portal.md#data-model-planned), [measurement tables](../architecture/call-measurement.md#data-model-additions), [workflow fields](../../design/portal-ui-options.md#what-the-workflow-adds-to-the-data-model).
- **Scope:** `packages/db/` (Drizzle schema, migrations, seed, RLS policies), root scripts `db:up`, `db:migrate`, `db:seed`, `db:reset`.
- **Tasks:**
  1. `db:up` starts `postgres:17` in Podman on a local port; credentials only in `.env`.
  2. Drizzle schema for every planned table, including `price_rates`, `cost_lines`, `tool_calls`, `call_scores`, `call_ratings`, `unanswered_questions` and the follow-up fields. Money as `numeric(12,6)`.
  3. Row-level security on every tenant table, set per transaction with `SET LOCAL app.tenant_id`.
  4. Seed: Fumifaster tenant, the test number, context v1 built from the current `fumifaster.ts`, price rates from `docs/costs.md`, and a second "Demo" tenant for isolation tests.
- **Done when:** `npm run db:reset` builds a fresh database; a test proves tenant A sees none of tenant B's rows in every table; `npm run verify` passes.
- **Out of scope:** the agent and portal using the database.

### M2 — The agent records calls

#### I3 — Tenant, context and durable call record

- **Goal:** the agent knows which business was called and records each call once.
- **Depends on:** I1. **Gate:** none. **Est.:** 1 day. **Plan:** [multi-tenancy](../architecture/transcript-portal.md#multi-tenancy), [agent changes](../architecture/transcript-portal.md#changes-needed-in-the-agent) 4–5.
- **Tasks:**
  1. Move `buildInstructions` and the profile type to a shared package so the portal can preview the same prompt later.
  2. On the webhook: read the called number from the SIP headers, look up `phone_numbers`, load the published context version, insert the `calls` row, then accept. An unknown number is rejected and logged by ID only.
  3. Replace the in-memory `CallRegistry` with the unique `openai_call_id`.
- **Done when:** replaying a fixture creates exactly one `calls` row with the right tenant and context version; sending the same webhook twice still gives one row; an unknown number creates none; `npm run verify` passes.
- **Out of scope:** transcripts.

#### I4 — Live transcript and call end

- **Goal:** every caller and agent line lands in Postgres in order, and listeners are told.
- **Depends on:** I3. **Gate:** none. **Est.:** 1–2 days. **Plan:** [real-time hops](../architecture/transcript-portal.md#answer-how-does-real-time-work-if-not-a-webhook), [agent changes](../architecture/transcript-portal.md#changes-needed-in-the-agent) 1–3 and 6.
- **Tasks:**
  1. Keep the sideband socket open for the whole call; send the greeting on it.
  2. Turn on caller transcription in the accept settings.
  3. Write `transcript_lines` with a per-call `seq` and `pg_notify('call_events', {tenant_id, call_id, seq})`.
  4. Mark the call ended on close; a sweeper marks calls `abandoned` if live too long.
  5. Write `call_events` for accepted, greeting, error and hang-up, without payload text.
- **Done when:** replaying each fixture produces ordered lines and the right final status; a test `LISTEN`er receives one notification per line; logs contain no transcript text (a test greps captured logs); `npm run verify` passes.

#### I5 — Cost capture

- **Goal:** every billable piece of a call becomes a cost line.
- **Depends on:** I4. **Gate:** none. **Est.:** 1–1.5 days. **Plan:** [how a cost is calculated](../architecture/call-measurement.md#how-a-cost-is-calculated).
- **Tasks:**
  1. From each `response.done` and caller transcription event, store quantities and compute `cost_usd` with the rate in effect.
  2. Phone line: estimated line during the call (duration × rate), marked `estimated`.
  3. Keep `calls.cost_total_usd` and `cost_basis` up to date.
- **Done when:** for each fixture, a test computes the expected total by hand from the fixture's usage numbers and seeded rates, and the database total matches to the cent; `npm run verify` passes.
- **Out of scope:** Twilio actual price (needs H1 to confirm the call ID header); showing cost.

**Milestone M2 end — gate H1.** The owner runs the agent against the real number, makes a test call, checks the rows, and approves an anonymized recording of the real events, kept for the I2 fixtures in M7. The agent then opens a vault pull request updating the plan's status lines.

### M3 — Live inbox

#### I6 — TanStack Start spike

- **Goal:** prove the risky part of the framework before building screens.
- **Depends on:** I1. **Gate:** D1. **Est.:** 1 day. **Plan:** [framework choice](../architecture/transcript-portal.md#framework-choice).
- **Scope:** `apps/portal/` (new), Playwright setup.
- **Tasks:**
  1. Create a TanStack Start app that runs as a Node server.
  2. Better Auth with the organization plugin and the D1 login method.
  3. One server route that streams SSE from a Postgres `LISTEN`, with reconnect using `Last-Event-ID`.
- **Done when:** a Playwright test logs in, opens the stream, runs `NOTIFY` and sees the event in under 2 seconds; after restarting the server the browser reconnects and receives the next event.
- **Fallback rule:** if this cannot pass within the 3 attempts, set I6 to `blocked`, write what failed, and propose redoing I6 with Next.js. Do not switch frameworks without the owner's yes.

#### I7 — Portal shell and call history

- **Goal:** a logged-in owner sees only their business's calls.
- **Depends on:** I6. **Gate:** D2. **Est.:** 1–2 days. **Plan:** [pages](../architecture/transcript-portal.md#recommended-ui).
- **Tasks:**
  1. Map Better Auth organizations to tenants; owner and viewer roles.
  2. Layout: nav (Calls, Follow-ups, Context, Team), business switcher, shadcn/ui.
  3. `/calls` list with TanStack Query and Table, typed URL filters (status, date, search).
  4. Every database read runs inside a transaction with `app.tenant_id` set.
- **Done when:** Playwright: a Fumifaster user sees seeded Fumifaster calls and no Demo calls, filters survive a reload, and the page works at a 375 px phone width.

#### I8 — Live calls inbox (Option A)

- **Goal:** watch a call's transcript appear live.
- **Depends on:** I4, I7. **Gate:** H1 recommended. **Est.:** 1.5–2 days. **Plan:** [chosen layout](../../design/portal-ui-options.md#chosen-layout).
- **Tasks:**
  1. Three panes: list (Live / Today / All), transcript, details. Phone layout list → transcript → details sheet.
  2. SSE per call with catch-up after the last `seq`; auto-scroll with "Jump to latest".
  3. Caller lines labeled "transcribed".
- **Done when:** Playwright with a fixture replay: two browser sessions see the same lines within about 1 second; reloading mid-call shows no missing or repeated lines; the phone layout works at 375 px.

### M4 — Context and measurement

#### I9 — Business context editor

- **Goal:** owners change what the agent knows without code.
- **Depends on:** I7 (and I3 for the agent side). **Gate:** none. **Est.:** 1.5–2 days. **Plan:** [context editor](../architecture/transcript-portal.md#business-context-editor-improvement-loop).
- **Tasks:** sections with TanStack Form and Zod; draft, publish and restore-as-new-version; prompt preview built by the shared `buildInstructions`; size in tokens; diff against the published version; publish recorded with user and time.
- **Done when:** Playwright publishes new Saturday hours; a fixture call started afterwards is accepted with instructions containing them, while a call already in progress kept the old version.
- **Out of scope:** the gaps panel (I15).

#### I10 — Live cost in the inbox

- **Goal:** see what a call is costing as it happens.
- **Depends on:** I5, I8. **Gate:** D3. **Est.:** 0.5–1 day. **Plan:** [who sees what](../architecture/call-measurement.md#who-sees-what).
- **Tasks:** running total in the call header and list; cost per agent turn and caller line; cost breakdown in the details pane; visible only to the roles D3 allows.
- **Done when:** Playwright: during a fixture replay the total rises after each agent turn and matches the database; a business user under the D3 default sees no dollar amounts.

#### I11 — Scoring job

- **Goal:** every ended call gets a score with reasons.
- **Depends on:** I4. **Gate:** D4 for the real model only. **Est.:** 2 days. **Plan:** [scoring](../architecture/call-measurement.md#scoring-at-the-end-of-a-call).
- **Tasks:**
  1. Postgres-backed job queue (`pg-boss`); a job queued when a call ends.
  2. Code checks: response speed, tool errors, invented-price pattern.
  3. AI review behind an interface with a fake for tests; rubric v1 stored as a versioned file; output checked with Zod.
  4. Combine with weights and hard-fail caps; save `call_scores` with rubric version, model and review cost; also write topic, summary and `unanswered_questions`; notify the portal.
- **Done when:** with the fake reviewer, each fixture gets the expected score; a fixture with a planted invented price is capped at 40 and flagged; re-running a job does not create a duplicate score.

#### I12 — Score in the inbox

- **Goal:** read a call's score and why.
- **Depends on:** I8, I11. **Gate:** none. **Est.:** 1 day.
- **Tasks:** score pane with criteria, flags and evidence links that scroll to the transcript line; score in the call list; Agree/Disagree rating with a note; per-turn cost sparkline for admins.
- **Done when:** Playwright: the score appears without a reload when the job finishes; clicking evidence highlights the right line; a rating is saved.

### M5 — Work and admin

#### I13 — Follow-up board (Option B)

- **Goal:** work callbacks without repeating the inbox.
- **Depends on:** I8 (I11 for the "why it's here" text). **Gate:** none. **Est.:** 1.5–2 days. **Plan:** [how A and B split the work](../../design/portal-ui-options.md#how-a-and-b-split-the-work).
- **Tasks:** `/follow-ups` with To call back, In progress and Done this week; drawer with reason, assignee, note, earlier calls from the same number and "Open call →"; drag and drop plus Start/Done buttons; phone list; "Send to follow-ups" in the inbox; the scoring job can flag calls.
- **Done when:** Playwright: a call sent from the inbox appears on the board in a second browser, moves to Done, and the inbox shows the new status; nothing on the board shows transcript text.

#### I14 — Platform admin overview

- **Goal:** you see every business, its cost and its quality.
- **Depends on:** I10. **Gate:** none. **Est.:** 2 days. **Plan:** [admin overview](../architecture/transcript-portal.md#platform-admin-overview-you-only).
- **Tasks:** platform-admin flag on the user; separate database role for cross-tenant reads; `/admin/tenants` table; view as admin with banner and audit log; add a business (tenant, number, first context, owner invite); `/admin/rates`; `/admin/health`.
- **Done when:** Playwright: an admin sees both seeded businesses with cost and score; opening one logs an audit row; a normal owner gets "not found" on every `/admin` page.

#### I15 — Gaps panel

- **Goal:** unanswered questions turn into better context.
- **Depends on:** I9, I11. **Gate:** none. **Est.:** 1 day.
- **Tasks:** grouped, counted unanswered questions linked to calls; "Add to section" pre-fills the editor; publishing marks the gap resolved by that version.
- **Done when:** Playwright: a fixture call with an unanswered question shows in the panel; adding the answer and publishing marks it resolved.

### M6 — Tools and privacy

#### I16 — Tool call framework and log

- **Goal:** any future tool is logged and shown the same way.
- **Depends on:** I8. **Gate:** none. **Est.:** 1–1.5 days. **Plan:** [tool calls](../architecture/call-measurement.md#tool-calls).
- **Tasks:** tool registry; tools turned on per context version; `tool_calls` rows with masked arguments, status, duration and cost; result sent back to OpenAI; tool lines in the transcript. Ship only a harmless test tool; real business tools wait for roadmap phase 3 decisions.
- **Done when:** the tool fixture shows a running then finished tool line in the live inbox; arguments containing a phone number are stored masked; a tool that is off for the context version is refused.

#### I17 — Privacy and retention

- **Goal:** the platform is ready for the privacy sign-off.
- **Depends on:** I12. **Gate:** none (H2 comes after). **Est.:** 1 day. **Plan:** [privacy and safety](../architecture/transcript-portal.md#privacy-and-safety).
- **Tasks:** nightly job deletes transcripts and tool arguments older than the retention setting (default 90 days); greeting disclosure text in the context editor; admin view audit is on; a test proves no transcript text reaches logs.
- **Done when:** a test with backdated calls deletes only expired data and keeps cost and score totals; `npm run verify` passes.

### M7 — Test batch (last)

Added 2026-12-02 ([why](#build-first-test-last)). These iterations write the automated tests for everything built in M1–M6, using each card's **Done when** list as the specification. A test that finds a bug fixes it in the same iteration when the fix is small; otherwise the agent records it in the tracker notes and opens a separate pull request.

#### I2 — Fake OpenAI Realtime server and event fixtures

- **Goal:** test whole calls without a phone or an OpenAI key.
- **Depends on:** I17 (moved to the test batch on 2026-12-02). **Gate:** none. **Est.:** 1 day.
- **Scope:** `packages/fake-realtime/` (or `apps/agent/test/fake/`), fixture files, agent settings for the OpenAI base URLs.
- **Tasks:**
  1. A local server that imitates the accept endpoint and the sideband WebSocket, and replays a fixture: a timed list of server events (caller transcription, agent transcript, `response.done` with `usage`, function calls, close).
  2. A helper that sends a correctly signed `realtime.call.incoming` webhook (made-up secret) with SIP headers, including the called number.
  3. Agent reads optional `OPENAI_API_BASE` and `OPENAI_REALTIME_URL` settings; defaults stay the real OpenAI URLs.
  4. Three fixtures: short Q&A call, call with a tool call, call with a hang-up mid-answer. Check event names and fields against the current OpenAI Realtime docs and note the date checked in the fixture folder's README.
- **Done when:** a test runs the agent against the fake server and a whole fixture call lands in Postgres; `npm run verify` passes. If H1 produced an approved recording, it is one of the fixtures.
- **Out of scope:** changing agent behavior beyond the two URL settings.


#### I18 — Agent and job tests

- **Goal:** the agent side is covered by tests that run without a phone or an OpenAI key.
- **Depends on:** I2. **Gate:** none. **Est.:** 2–3 days.
- **Tasks:** turn the **Done when** lists of I3, I4, I5, I11, I16 and I17 into tests against the fake server and the test database, including: one row per call and duplicate webhooks, ordered lines and one `NOTIFY` per line, no transcript text in logs, cost totals to the cent, scores with the fake reviewer and the invented-price cap, masked tool arguments, and retention deleting only expired text.
- **Done when:** every listed check has a passing test; `npm run verify` passes.

#### I19 — Portal browser tests

- **Goal:** the portal's screens are covered by Playwright tests (scripts that drive a real browser).
- **Depends on:** I2. **Gate:** none. **Est.:** 2–3 days.
- **Tasks:** set up Playwright; turn the **Done when** lists of I6, I7, I8, I9, I10, I12, I13, I14 and I15 into browser tests driven by fixture replays, including the phone width (375 px) checks.
- **Done when:** every listed check has a passing test; `npm run verify` runs them; then the loop stops at **H2**.


## Progress tracker

I0 creates `docs/portal/PROGRESS.md` in the code repository with this content. The agent updates it in every iteration's pull request; you edit the Gates table to clear a gate.

```markdown
# Call portal progress

Plan: ~/Projects/Documentation/SyncedProjects/voice-agent-platform/portal/iterations.md

## Gates

| ID | Status | Decision |
|---|---|---|
| D1 | use default | 2026-12-02: email magic link; dev prints the link to the server console |
| D2 | use default | 2026-12-02: English; all visible strings in one messages file per screen |
| D3 | use default | 2026-12-02: cost visible to platform admin only; businesses see minutes |
| D4 | use default | 2026-12-02: fake reviewer in tests, model set by config; owner picks the real model after 10–20 test calls |
| H1 | open | |
| H2 | open | |

## Iterations

| ID | Iteration | Status | PR | Updated | Notes |
|---|---|---|---|---|---|
| I0 | Workspace, verify command, tracker | in_review | | | |
| I1 | Postgres, schema, RLS | todo | | | |
| I3 | Tenant, context, call record | todo | | | |
| I4 | Live transcript and call end | todo | | | |
| I5 | Cost capture | todo | | | |
| I6 | TanStack Start spike | todo | | | |
| I7 | Portal shell and call history | todo | | | |
| I8 | Live calls inbox (A) | todo | | | |
| I9 | Business context editor | todo | | | |
| I10 | Live cost in the inbox | todo | | | |
| I11 | Scoring job | todo | | | |
| I12 | Score in the inbox | todo | | | |
| I13 | Follow-up board (B) | todo | | | |
| I14 | Platform admin overview | todo | | | |
| I15 | Gaps panel | todo | | | |
| I16 | Tool call framework and log | todo | | | |
| I17 | Privacy and retention | todo | | | |
| I2 | Fake OpenAI Realtime server (test batch) | todo | | | |
| I18 | Agent and job tests | todo | | | |
| I19 | Portal browser tests | todo | | | |
```

Statuses: `todo`, `in_progress`, `in_review`, `blocked`, `done`. A gate is cleared when its Status is `cleared` or `use default`.

## Mapping to the plan's build steps

This table maps each build step in the [plan's build order](../architecture/transcript-portal.md#build-order) to its iteration, so either list can be used.

| Plan step | Iteration |
|---|---|
| 1 Workspaces | I0 |
| 2 Framework spike | I6 |
| 3 Postgres, schema, RLS | I1 |
| 4 Tenant and context | I3 |
| 5 Transcript | I4 |
| 6 Portal skeleton | I7 |
| 7 Live | I8 |
| 8 Context editor | I9 |
| 9 Privacy | I17 |
| 10–13 Cost, live cost, scoring, tools | I5, I10, I11 + I12, I16 |
| 14 Admin overview | I14 |
| 15 Gaps panel | I15 |
| 16 Follow-up board | I13 |
| Tests for all of the above | I2, I18, I19 (M7, added 2026-12-02) |

Total: about 24–32 agent working days (sum of the card estimates, including the M7 test batch), plus your review time and the gates.
