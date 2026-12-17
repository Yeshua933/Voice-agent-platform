---
aliases:
  - AI voice agent platform
  - AI phone receptionist
  - Fumifaster pilot
---

# Voice agent platform

**One-line:** Build a reusable AI phone receptionist in Mexico, proving voice connectivity and business value first with Fumifaster in Playa del Carmen.

**Up:** [SyncedProjects](../README.md).

**Status (2026-12-17)** — Lightsail is serving the application. One Spanish sandbox call passed. Customer forwarding remains blocked. Start with [implemented features and production verification](portal/production-readiness.md) and the [pilot checklist](pilots/fumifaster/go-live.md).

## Project map

Use this table to open the owner of each topic.

| I need to… | Start here |
|---|---|
| Compare shipped features, local tests and outstanding production checks | [Production readiness](portal/production-readiness.md) |
| See the next action and blockers | [Active work](ACTIVE.md) |
| See agreed but unscheduled work: Go scoring worker, job queue choice, paid AI scoring | [Backlog](BACKLOG.md) |
| Understand how Twilio, OpenAI and the backend connect | [Infrastructure](infrastructure/README.md) |
| Follow the phased implementation and scale gates | [Roadmap](roadmap/README.md) |
| Read the original portal designs: transcripts, live monitoring, business context, UI, cost and scoring | [Call portal plan](portal/transcript-portal.md) · [UI layout options](portal/transcript-portal-ui-options.md) · [Cost, tools and scoring](portal/call-measurement.md) |
| Trace the original build order | [Portal iterations](portal/iterations.md) |
| Compare AI models and managed providers | [AI options](ai/README.md) |
| Calculate pilot cost, server costs, startup investment, and margins | [Financials](financials/README.md) · [Startup investment and server costs](financials/startup-investment-and-server-costs.md) |
| Understand target clients, founders, offering, branding, and licensing | [Business](business/README.md) · [Product offering & client presentation](business/product-offering-and-client-presentation.md) · [Naming, branding & domains](business/naming-branding-and-domains.md) · [Platform licensing](business/platform-licensing-and-ventures.md) |
| Prepare a fictional hotel demonstration | [Hoteles Brisa Nopal](pilots/README.md#hotel-chain-demonstration) |
| Configure and validate the pilot | [Fumifaster](pilots/README.md) · [Go-live and onboarding checklist](pilots/fumifaster/go-live.md) |

Keep implementation code in the code repository, and never store credentials, caller details or raw transcripts in this vault. The unrelated Florida pest-control business remains [separate](../fumigation-business/README.md). Follow the [documentation standards](../../Vault/documentation/README.md).
