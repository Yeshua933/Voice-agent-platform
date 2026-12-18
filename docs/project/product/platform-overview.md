---
aliases:
  - voice agent capabilities
  - platform features
  - what the product does
---

# Platform overview and live capabilities

**One-line:** A multi-tenant AI phone receptionist and web portal that answers routine business calls in Spanish (with optional English on request), logs transcripts, and routes callbacks to staff without inventing facts.

**Up:** [Product](README.md) · [Project map](../README.md).

**Status (2026-12-17):** Deployed on `voice.whitetower.app` through PR #78. Local unit/E2E tests pass and Fumifaster plus the Hoteles Brisa Nopal demo exist in production; controlled live telephone traffic on production is still pending final webhook and pilot sign-off ([Production readiness](../technical/production-readiness.md)). Review by 2027-02-15.

## Core capabilities live in the portal

The table below lists each product capability currently built and deployed, along with who uses it.

| Capability | What it does | Primary users |
|---|---|---|
| **AI phone receptionist** | Answers incoming calls via Twilio + OpenAI Realtime using only the business's published Knowledge profile, greeting, hours, and spoken privacy disclosure. | Callers |
| **Spanish-first with English on request** | Defaults to Mexican Spanish and can switch smoothly to English when a caller asks (opt-in toggle in Setup and Knowledge). | Callers in hospitality and bilingual service businesses |
| **Configurable Dashboard (`/dashboard`)** | Per-business home view with onboarding progress notices, Getting Started checklist, call KPIs, recent calls, open follow-ups, unanswered questions, minutes usage, and customizable layout presets (`Standard`, `Hotel / Hospitality`, `Home services`). | Business owners, admins, managers, partners |
| **Knowledge drafts and technical review** | Draft-vs-published editing for FAQs, hours, greeting, and boundaries. Co-founders and partners propose updates into `Console -> Approvals` so nothing changes on a live phone line without technical review before publishing. | Business owners, managers, co-founders, technical admin |
| **Calls, transcripts, and Follow-ups** | Searchable call log with transcripts, automated quality scoring, unanswered question tracking, and a Follow-up board for staff callbacks. | Business team and co-founders |
| **Customer Help Center (`/help`)** | Bilingual Mexican Spanish and English step-by-step guides strictly isolated from internal or financial docs. | Customers |
| **Agent-first screen assistant** | Collapsible bilingual copilot aware of the active screen, UI layout, and data with low-token models and confirmation-gated actions. Enabled by default for the technical admin (`platform_owner`); **off by default** for client businesses unless opted in via `Console → Features` (`ai_assistant`). | Technical admin (default), opted-in businesses |
| **Role-based authentication** | Email + password sign-in with self-service password reset, magic-link backup, per-business roles (`owner`, `admin`, `manager`, `staff`, `viewer`), and platform roles (`platform_owner`, `partner`, `support`, `developer`, `billing`). | All portal users |

## Explicit Phase 1 boundaries

Do not promise or sell the following items in client demos or proposals until their roadmap gates pass ([Roadmap](../ROADMAP.md)):

- Live PMS/hotel reservation writes, calendar booking writes, or payment collection over the phone.
- Automated WhatsApp or SMS follow-up delivery (follow-ups are currently worked by a person from the portal).
- POS/restaurant order taking or clinical medical advice.
- Exposing raw platform API or telephony USD costs to business users or partners (minutes usage only).

## Related

- [Production readiness](../technical/production-readiness.md)
- [Client presentation and offering](../marketing/client-presentation-and-offering.md)
- [Hoteles Brisa Nopal demo](../operations/pilots/README.md#hotel-chain-demonstration)
