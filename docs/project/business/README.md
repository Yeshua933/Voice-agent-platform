# Voice agent business model

**One-line:** Run a controlled low-volume pilot on the brother's 7-year Playa del Carmen fumigation business (Fumifaster), then expand into his existing hotel relationships and local Mexican and US bilingual businesses with his wife supporting marketing and operations.

**Up:** [Project map](../README.md).

**Status (2026-12-17):** Operating team is Yeshua, his brother, and his brother's wife. Live site runs at `voice.whitetower.app`; pricing, ownership percentages, and formal legal agreements remain open before charging paid customers. Review by 2027-02-15.

## Founders and operating responsibilities

The team combines US platform engineering with a 7-year Playa del Carmen operating business and warm hotel relationships. The table below maps each person's primary lane and portal role.

| Person | Location | Role | Primary responsibilities | Portal access ([PR #71](../technical/production-readiness.md#business-partner-access)) |
|---|---|---|---|---|
| Yeshua | United States | Technical partner and platform owner | Engineering, Lightsail hosting, OpenAI/Twilio/Resend infrastructure, security, cost controls, and final owner approvals | `Platform owner` (full console and approvals) |
| Brother | Playa del Carmen, Mexico | Business partner and sales lead | Local sales, leveraging 7-year Fumifaster credibility and existing hotel client relationships, pilot validation, and Mexico client operations | `Business Partner` in Console → Team (individual email; optional Fumifaster team role) |
| Brother's wife | Playa del Carmen, Mexico | Marketing and operations support | Marketing videos and presentations, social media, helping prepare client Knowledge/FAQs, reviewing transcripts, and managing follow-ups | `Business Partner` in Console → Team (individual email, if supporting multiple businesses) or Fumifaster-only role in Settings → Team |

Ownership percentages, compensation, expenses, intellectual property, exit rights, and legal/tax structure remain open; document the agreement before accepting paid customers.

## Pilot and go-to-market approach

Use Fumifaster as a **controlled, low-volume pilot** first—routing only a small slice of calls (such as selected test or unanswered/after-hours calls) rather than exposing the full 7-year phone line on Day 1. In parallel, use the brother's established trust with Playa del Carmen hotels and the fictional [Hoteles Brisa Nopal](../operations/pilots/README.md#hotel-chain-demonstration) walkthrough to pitch hospitality and local service owners.

Prioritize businesses where missed calls lose enough contribution to justify a monthly service. Fumifaster is the first pilot; future segments below are candidate targets grounded in existing local relationships.

| Segment | Candidate workflow | Go-to-market advantage |
|---|---|---|
| Pest control and home services (Fumifaster first) | Controlled low-volume quote inquiries and callback capture | Owned 7-year operating business in Playa del Carmen; safe real-world proof |
| Hotels and boutique hospitality | 24/7 Spanish/English guest Q&A, amenities, check-in/pet/breakfast policies | Brother already services hotels in Playa del Carmen; [Hoteles Brisa Nopal](../operations/pilots/README.md#hotel-chain-demonstration) demo ready |
| Tour operators and car rentals | Availability inquiries, bilingual tourist Q&A, and callback leads | High missed-call value and strong English-on-request fit |
| Property managers and real estate | Qualify bilingual leads and log callback requests | High ticket value per recovered inquiry |
| Restaurants with substantial phone traffic | Hours, location, menu/group inquiries (POS integration deferred) | Frequent missed calls during peak service hours |
| Clinics | Administrative scheduling inquiries only (requires privacy controls) | High appointment value; keep out of Phase 1 until compliance is verified |

Avoid very small businesses with little phone traffic unless the measured economics work. Have the business partner interview hotel and local contacts about call volume, missed inquiries, English-speaking callers, current software, and willingness to pay.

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
