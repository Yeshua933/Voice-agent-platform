# Voice agent business model

**One-line:** Run a controlled low-volume pilot on Fumifaster (the 7-year Playa del Carmen fumigation business operated by our Mexico co-founder), then expand into existing hotel relationships and local Mexican and US bilingual businesses with dedicated marketing and operations support.

**Up:** [Project map](../README.md).

**Status (2026-12-18):** Equal 50/50 co-founding partnership combining US engineering with Playa del Carmen commercial operations and dedicated marketing/operations support. Live site runs at `voice.whitetower.app`; pricing and formal legal/tax agreements remain to be documented before charging paid customers. Review by 2027-02-15.

## Co-founders and operating responsibilities

The two co-founders share **equal 50/50 ownership** of the venture, combining US platform engineering with a 7-year Playa del Carmen operating business and warm hotel relationships. The table below maps each person's operating lane and software access level in the portal.

| Person | Location | Role | Primary responsibilities | Portal software access ([PR #71](../technical/production-readiness.md#business-partner-access)) |
|---|---|---|---|---|
| **Yeshua** | United States | **Co-founder — Technology & Product** | Engineering, Lightsail hosting, OpenAI/Twilio/Resend infrastructure, security, cost controls, and technical production reviews | `Technical admin` (`platform_owner` system role — server & deploy guardrails, not sole business ownership) |
| **Playa del Carmen Co-founder** | Playa del Carmen, Mexico | **Co-founder — Commercial & Mexico Operations** | Commercial strategy, local sales leveraging 7-year Fumifaster credibility and existing hotel client relationships, pilot validation, and Mexico client operations | `Co-founder / Partner` (`partner` role in Console → Team; optional Fumifaster team role) |
| **Marketing & Operations Lead** | Playa del Carmen, Mexico | **Marketing & Operations** | Marketing videos and presentations, social media, helping prepare client Knowledge/FAQs, reviewing transcripts, and managing follow-ups | `Co-founder / Partner` (`partner` role if supporting multiple businesses) or Fumifaster-only role in Settings → Team |

The two co-founders own the venture **50/50**; formal legal/tax structure, compensation, expenses, intellectual property, and exit terms will be documented in a written agreement before accepting paid customers.

## Pilot and go-to-market approach

Use Fumifaster as a **controlled, low-volume pilot** first—routing only a small slice of calls (such as selected test or unanswered/after-hours calls) rather than exposing the full 7-year phone line on Day 1. In parallel, leverage established local trust with Playa del Carmen hotels and the fictional [Hoteles Brisa Nopal](../operations/pilots/README.md#hotel-chain-demonstration) walkthrough to pitch hospitality and local service owners.

Prioritize businesses where missed calls lose enough contribution to justify a monthly service. Fumifaster is the first pilot; future segments below are candidate targets grounded in existing local relationships.

| Segment | Candidate workflow | Go-to-market advantage |
|---|---|---|
| Pest control and home services (Fumifaster first) | Controlled low-volume quote inquiries and callback capture | Owned 7-year operating business in Playa del Carmen; safe real-world proof |
| Hotels and boutique hospitality | 24/7 Spanish/English guest Q&A, amenities, check-in/pet/breakfast policies | Existing trusted relationships servicing Playa del Carmen hotels; [Hoteles Brisa Nopal](../operations/pilots/README.md#hotel-chain-demonstration) demo ready |
| Tour operators and car rentals | Availability inquiries, bilingual tourist Q&A, and callback leads | High missed-call value and strong English-on-request fit |
| Property managers and real estate | Qualify bilingual leads and log callback requests | High ticket value per recovered inquiry |
| Restaurants with substantial phone traffic | Hours, location, menu/group inquiries (POS integration deferred) | Frequent missed calls during peak service hours |
| Clinics | Administrative scheduling inquiries only (requires privacy controls) | High appointment value; keep out of Phase 1 until compliance is verified |

Avoid very small businesses with little phone traffic unless the measured economics work. The commercial co-founder leads discovery interviews with hotel and local contacts covering call volume, missed inquiries, English-speaking callers, current software, and willingness to pay.

## Proposed service packages

These are feature hypotheses, not advertised offers or finalized Mexican peso (MXN) prices.

| Package | Scope |
|---|---|
| Basic | AI receptionist, approved FAQs, Spanish-first with optional English on request, live portal and Follow-up board, included minutes |
| Professional | Basic plus higher minute allowance and future calendar or messaging integrations once verified |
| Advanced | Professional plus custom workflows and multi-property setups; quote separately |

Do not sell automated bookings, WhatsApp, or POS/PMS integrations until those phases are verified ([Production readiness](../technical/production-readiness.md)). Setup charges, monthly rates, and per-minute overages depend on [Financials](../financials/README.md) and [Startup investment and server costs](../financials/startup-investment-and-server-costs.md).

## Related commercial domains

The table below routes to each related commercial, branding, and product domain owned under this project.

| Topic | Owner note |
|---|---|
| How to choose monthly package prices, tiers, overages, and add-ons | [How to choose the right package prices](choosing-package-prices.md) |
| Side-by-side AI receptionist competitors in Mexico and the United States | [Competition in Mexico and the United States](competition-mexico-and-us.md) |
| Product offering, cost vs. value, marketing video scripts, and Hoteles Brisa Nopal presentation guide | [Client presentation and offering](../marketing/client-presentation-and-offering.md) |
| Bilingual US and Mexico brand naming, visual theme, and domain selection effort | [Naming, branding, and domains](../design/naming-and-domains.md) |
| Live product capabilities and Phase 1 scope boundaries | [Platform overview](../product/platform-overview.md) |
| Server costs, initial cash investment (inversion inicial), and Mexico break-even budget | [Startup investment, server costs, and Mexico launch budget](../financials/startup-investment-and-server-costs.md) |
