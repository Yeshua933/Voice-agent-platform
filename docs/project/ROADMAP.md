# Voice agent implementation phases

**One-line:** Deliver a working call first, then business knowledge, lead actions, live validation and only then a second tenant.

**Up:** [Project map](README.md).

**Status (2026-12-17)** — Sandbox connectivity passed on Dec 3. Discovery still needs owner approval and business knowledge awaits the [20-call evaluation](operations/pilots/fumifaster/testing.md). Shipped platform capabilities are tracked in [production readiness](technical/production-readiness.md).

## Phase gates

Each phase has an observable exit criterion. Work can stop at any gate without committing to future scope.

| Phase | Work | Exit criterion |
|---|---|---|
| 0 Discovery | Public business context; confirm unknowns | Owner approves basic demo context |
| 1 Connectivity | Twilio number, OpenAI SIP, signed webhook, greeting | A Spanish call succeeds on a sandbox number |
| 2 Business knowledge | Static profile, conversational restrictions, evaluation | Answers match known facts; no invented prices |
| 3 Business actions | Service requests, validated function calls, persistence, email | Synthetic lead saved and delivered exactly once |
| 4 Live pilot | Conditional forwarding, monitoring, feedback and rollback | Owner signs off on safety and business value |
| 5 Automation | Scheduling, WhatsApp, integration only if justified | Each workflow verified independently |
| 6 Second tenant | Number routing, tenant data, metering, onboarding | Second business added without core code changes |

## Iteration discipline

Start with one vertical slice per pull request. Maintain the code changelog and update the owning vault note after review. Prefer a single small backend and static business profile now; add persistence only when the first business action needs it. Measure call minutes, model token usage, response latency, correct answers and lead conversion before selecting a commercial price. No calendar, POS, dashboard, billing or recording is required for the initial demo.

Before production, verify failure handling, privacy, spend controls and owner sign-off. See [pilot tests](operations/pilots/fumifaster/testing.md).
