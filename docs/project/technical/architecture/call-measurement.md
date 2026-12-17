---
aliases: [call cost, cost per call, cost per turn, call scoring, call score, tool calls, function calls, LLM judge, call quality]
status: plan
reviewed: 2026-12-02
---

# Call cost, tool calls and scoring — plan

**One-line:** How the portal will show what each part of a call costs to run, every tool the agent calls, and a quality score computed after the call ends.

**Up:** [Call portal plan](transcript-portal.md). That note owns the architecture, live streaming and build order; this one covers measuring each call. Screens are in [UI layout options](../../design/portal-ui-options.md#chosen-layout).

**Historical design.** For the implementation as of 2026-12-17, see [features and production verification](../production-readiness.md). The status and examples below describe the original plan.

**Status (2026-12-02):** **Planned.** Nothing here is implemented. The agent has no tools yet (roadmap phase 3), and no call has been made, so every cost figure below is an example, not a measurement.

## What "cost" means here

Cost is **what the platform pays to run the call**: OpenAI usage, Twilio minutes and the after-call scoring. It is not what the business charges its customers. Current list prices and estimates live in the code repository's `docs/costs.md` (about $0.07–0.16 for a 3-minute call, estimated).

### The parts of a call and where each cost comes from

This table lists each part of a call, what is billed, and the source of the number.

| Part | What is billed | Source of the number | When it is known |
|---|---|---|---|
| Each agent turn | OpenAI Realtime tokens: audio in, audio out, text in, text out, cached input | `usage` on the `response.done` event (the sideband socket already receives this event) | Right after each turn, so the live view can show a running total |
| Each caller line | Speech-to-text for the caller's audio | `usage` on the caller transcription event | Right after each caller line |
| Each tool call | Any outside service the tool uses (often $0) | The agent's own tool code | Right after the tool returns |
| Phone line | Twilio per-minute charge for the whole call | **Estimate** from duration × rate during the call; **actual** from Twilio's call record after it ends | Estimate live; actual minutes to hours later |
| After the call | Summary and scoring model usage | `usage` on that API response | When scoring finishes |
| Not per call | Phone number monthly fee | Fixed | Shown in the admin monthly view, not on calls |

Two things to know when reading the numbers:

- **Later turns cost more.** Every agent turn re-reads the whole conversation so far as input, partly at the cheaper cached rate. A turn near the end of a long call can cost several times the first one. The per-turn view makes this visible.
- **Every cost line has a basis:** `measured` (from a usage event), `estimated` (rate × duration) or `actual` (from the provider's bill or call record). The UI shows estimated amounts with a "~".

### How a cost is calculated

1. The agent stores the **raw quantities** from each event (tokens by type, seconds, minutes). It never stores only a dollar amount.
2. A `price_rates` table holds each rate with the date it took effect, seeded from `docs/costs.md`. Example rows: `openai / gpt-realtime-2.1-mini / audio_input / $10 per 1M tokens`, `twilio / us_local_inbound / $0.0034 per minute`.
3. Cost = quantity × the rate in effect at call time. The line keeps the ID of the rate used, so a later price change never rewrites old calls.
4. Money is stored as `numeric(12,6)` (exact decimals), never floating point.

To verify when implementing: the exact `usage` field names on OpenAI's events, and whether Twilio passes its call ID (`X-Twilio-CallSid`) in the SIP headers OpenAI forwards. Without that ID, the Twilio line stays an estimate until it is matched by time and number.

## Tool calls

**Planned for roadmap phase 3.** The current agent only answers questions. When tools arrive (for example `save_service_request`, `check_service_area`), each call to one is logged and shown in the transcript where it happened.

The steps for one tool call:

1. OpenAI sends a function call over the sideband socket: tool name and arguments.
2. The agent writes a `tool_calls` row (`running`) and notifies the portal.
3. The agent runs the tool, then updates the row: `ok` or `error`, duration, a short result, and any outside cost.
4. The agent sends the result back to OpenAI, which continues the conversation.

The transcript shows a small line between the bubbles, for example `⚙ check_service_area(zona: "Tulum") → no coverage · 120 ms`. Arguments are stored with personal data masked (names, phones, addresses), because they often repeat what the caller said.

Each context version lists which tools are turned on for that business, so the record shows what the agent was allowed to do on any given call.

## Scoring at the end of a call

After the call ends, a background job gives it a score from 0 to 100. It never runs during the call, so it cannot slow the agent down.

```mermaid
flowchart LR
    A[Call ends] --> B[Job queued in Postgres]
    B --> C[Automatic checks<br/>code, no AI cost]
    B --> D[AI review<br/>text model + rubric]
    C --> E[Combine into score 0–100<br/>apply hard-fail caps]
    D --> E
    E --> F[Save score, cost of review]
    F --> G[Portal updates call]
    G -. owner can agree or disagree .-> H[Human rating]
```

Editable source: [call-scoring-flow.mmd](call-scoring-flow.mmd). Alt text: when a call ends, a queued job runs code checks and an AI review, combines them into a 0–100 score, saves it and updates the portal, where the owner can add their own rating. All planned.

### What the score measures

This table lists each part of the score, how it is checked, and its proposed weight.

| Criterion | How it is checked | Weight |
|---|---|---|
| Accuracy | AI review: every fact the agent said matches the context version used | 30 |
| Follows the rules | AI review plus code checks: no invented prices, no collecting personal data (current rule), no promises of appointments | 25 |
| Resolved the caller's need | AI review: answered, or correctly sent to the business's contact | 20 |
| Clarity and tone | AI review: short, polite, one question at a time, Spanish | 10 |
| Speed | Code: time from the caller stopping to the agent starting to answer, from socket event timestamps | 10 |
| Tool use | Code: tool errors and retries (counts once tools exist; until then its weight moves to Accuracy) | 5 |

**Hard-fail caps:** some problems cap the score no matter what else went well. An invented price or a promised appointment caps it at 40 and raises a red flag on the call.

Each AI-review criterion stores a 1–5 rating, a one-sentence reason, and the transcript line numbers it is based on, so a click jumps to the evidence.

### Keeping the score trustworthy

- **Versioned rubric:** the criteria and prompt are stored with a version number. Each score records the rubric version and model used. Changing the rubric never silently changes old scores; old calls can be re-scored on purpose.
- **Human rating:** the owner can mark a call 👍/👎 with a note. Comparing these with the AI score shows whether the rubric needs work.
- **Gaps feed the context editor:** questions the review finds unanswered go to the gaps list in the [workflow](../../design/portal-ui-options.md#start-from-the-workflow-not-the-screens).
- **Cost of scoring is part of the call's cost**, shown as its own line.
- **Privacy:** the review sends the transcript text to the model provider, so the privacy notice must cover it. Send only the transcript and the context version, never the caller's number.

The job queue runs on Postgres (for example the `pg-boss` library), so no Redis or extra service is needed. The same job can also write the one-line topic and short summary for the call list.

## Data model additions

These tables extend the [portal data model](transcript-portal.md#data-model-planned). All have `tenant_id` and the same row-level security.

```mermaid
erDiagram
    calls ||--o{ cost_lines : "costs"
    calls ||--o{ tool_calls : "makes"
    calls ||--o{ call_scores : "scored by"
    calls ||--o{ call_ratings : "rated by"
    price_rates ||--o{ cost_lines : "priced with"
    calls { uuid id uuid tenant_id numeric cost_total_usd text cost_basis }
    cost_lines { uuid id uuid call_id int seq text part text provider jsonb quantities uuid rate_id numeric cost_usd text basis timestamptz at }
    price_rates { uuid id text provider text sku text unit numeric usd_per_unit date effective_from date effective_to text source_url }
    tool_calls { uuid id uuid call_id int seq text name jsonb arguments_masked text status int duration_ms text result_summary numeric cost_usd }
    call_scores { uuid id uuid call_id int overall jsonb criteria jsonb flags text rubric_version text model numeric review_cost_usd timestamptz at }
    call_ratings { uuid call_id uuid user_id bool thumbs_up text note timestamptz at }
```

Editable source: [call-measurement-erd.mmd](call-measurement-erd.mmd).

- `cost_lines.part` is `turn`, `caller_transcription`, `tool`, `phone`, `summary` or `scoring`. `seq` places turn and tool costs next to the matching transcript line.
- `calls.cost_total_usd` is a running total updated with each new line, so the call list doesn't add up lines on every load.
- `price_rates` is shared across tenants and editable by the platform admin only.

## Who sees what

This table shows who can see each measurement, as decided on 2026-12-02.

| Data | Business owner | Business viewer | Platform admin |
|---|---|---|---|
| Score and criteria | Yes | Yes | Yes |
| Tool calls | Yes | Yes | Yes |
| Cost per turn and per call | No | No | Yes |
| Minutes used | Yes | No | Yes |

Costs are your margin, so by default only you see them. A business sees minutes, which is what a per-minute plan would bill them for.

## Build steps

These extend the [portal build order](transcript-portal.md#build-order). Estimates are rough guesses.

| # | Step | Done when | Est. |
|---|---|---|---|
| 10 | `price_rates` seeded from `docs/costs.md`; agent writes `cost_lines` from usage events; Twilio estimate during call, actual after | A test call's total matches the OpenAI usage page within a few cents | 1–2 days |
| 11 | Cost shown live: running total in the call header, per-turn cost under agent lines (admin only) | Watching a live call, the total rises after each agent turn | 0.5–1 day |
| 12 | Scoring job: queue, code checks, AI review with rubric v1, combine, save, notify | Every ended test call gets a score with reasons; a planted invented price caps it at 40 | 2 days |
| 13 | Tool call log and transcript chips (with the first phase 3 tool) | A tool call appears in the transcript while the call is live, with status and duration | 1 day |

## Open decisions

- **Do businesses see cost?** Decided 2026-12-02: no, admin only; businesses see minutes.
- **Which model reviews calls?** Decided 2026-12-02: built with a fake reviewer for tests and a model set by configuration. The owner picks the real model, a low-cost text model on the existing OpenAI account, by testing rubric v1 on the first 10–20 test calls against their own ratings.
- **Score weights:** the weights above are a starting guess; adjust after comparing with human ratings.
