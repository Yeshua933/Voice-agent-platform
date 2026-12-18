---
aliases:
  - AI voice agent platform
  - AI phone receptionist
  - Fumifaster pilot
---

# Voice agent platform

**One-line:** Build a reusable AI phone receptionist in Mexico, proving voice connectivity and business value first with Fumifaster in Playa del Carmen.

**Up:** [SyncedProjects](../README.md).

**Status (2026-12-17)** — Lightsail is serving the application at `voice.whitetower.app`. One Spanish sandbox call passed; customer forwarding remains off until pilot sign-off. Start with [Production readiness](technical/production-readiness.md) and the [Fumifaster onboarding checklist](operations/pilots/fumifaster/go-live.md).

## System card

| Field | Value |
|---|---|
| **System key** | `voice-agent-platform` ([Systems registry](../../Vault/documentation/model/registry.md#systems)) |
| **Profile** | `venture` ([App documentation standard](../../Templates/App%20Documentation%20Standard.md)) |
| **Live URL** | `https://voice.whitetower.app` (in-app docs: `/console/docs`, `/help`) |
| **Code repo** | `Yeshua933/Voice-agent-platform` |
| **Stack & hosting** | TanStack Start + Postgres 17 + OpenAI Realtime on Lightsail (`firefly-traefik`) |
| **Docs sync** | `npm run docs:sync` in repo + automatic `docs-hub` build |

## Start here

Use these root hubs to check current work, milestones, and shipped changes.

| Doc | Answers |
|---|---|
| **[Active work](ACTIVE.md)** | Immediate priorities, next actions, and open blockers |
| **[Roadmap](ROADMAP.md)** | Phased implementation milestones and scale exit gates |
| **[Backlog](BACKLOG.md)** | Agreed, unscheduled work (Go scoring worker, job queue, paid AI scoring) |
| **Changelog** | Shipped production releases in `Yeshua933/Voice-agent-platform/CHANGELOG.md` |

## Domains

This project follows the [Startup project documentation layout](../../Templates/Startup%20Project%20Layout.md) under the Vault `engineering` profile. Each domain owns one subject and maps to one visibility tier in the live portal (`/console/docs`).

| Domain | Owns | Default visibility | Start at |
|---|---|---|---|
| **`business/`** | Business model, founders and roles, target segments, service packages | Partner + Owner | [Business](business/README.md) |
| **`product/`** | Living product capabilities, portal features, Phase 1 scope boundaries | Partner + Owner | [Product](product/README.md) |
| **`design/`** | Brand naming, domains, visual theme, portal UI/UX layout options | Partner + Owner | [Design](design/README.md) |
| **`marketing/`** | Client presentation deck, value prop, video scripts, outreach | Partner + Owner | [Marketing](marketing/README.md) |
| **`operations/`** | Client onboarding SOP, live demos (Hoteles Brisa Nopal), Fumifaster pilot, QA | Partner + Owner | [Operations](operations/README.md) |
| **`legal/`** | Spoken AI/privacy disclosures, Mexican LFPDPPP, Twilio bundle, contract checklists | Partner + Owner | [Legal](legal/README.md) |
| **`financials/`** | Server costs, startup investment (*inversión inicial*), pilot unit economics | Owner / Billing | [Financials](financials/README.md) |
| **`technical/`** | Production readiness, architecture, infrastructure, deploy plan, AI options, history | Owner / Developer | [Technical](technical/README.md) |

*(Founder-only governance notes live in `private/` inside this Vault and are automatically excluded from syncing to the app repository and live portal.)*

## Three-way documentation sync rule

Whenever project documentation changes, keep all three surfaces synchronized in the same task:

1. **Vault (canonical Markdown):** Author or update narrative, business, design, marketing, operational, legal, financial, and technical notes here under `SyncedProjects/voice-agent-platform/` and publish a ready pull request to `Yeshua933/vault`.
2. **Code repository (`docs/project/` and `docs/`):** Run `npm run docs:sync` inside `Voice-agent-platform` to mirror non-private Vault Markdown files into `docs/project/` (`private/**` is excluded automatically), update any repo operational docs (`docs/*.md`, `docs/demos/*`, `docs/help/*`, `CHANGELOG.md`), and open a pull request to `Yeshua933/Voice-agent-platform`.
3. **Live portal (`/console/docs` and `/help`):** Merging the `Voice-agent-platform` pull request automatically deploys the synced Markdown files so owners, partners, and customers see up-to-date HTML and Markdown documentation on `https://voice.whitetower.app`.

Keep implementation code in `Yeshua933/Voice-agent-platform`, and never store credentials, caller details, or raw transcripts in this Vault. The unrelated Florida pest-control business remains [separate](../fumigation-business/README.md). Follow the [documentation standards](../../Vault/documentation/README.md).
