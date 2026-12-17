---
aliases:
  - Venture B
  - US wellness venture
  - Leandro and Frankie venture
  - nearshore wellness growth pod
  - AI intake and ads for US wellness
---

# US wellness growth and AI intake venture

**One-line:** Sell a US-dollar full-stack growth and appointment system—paid ads, social media, 60-second bilingual AI intake, and Mexico/Argentina nearshore setters—to US health, fitness, and wellness businesses by licensing the core platform.

**Up:** [Business](README.md) · [Project map](../README.md) · [Core platform licensing and multi-venture separation](platform-licensing-and-ventures.md).

**Status (2026-12-17):** Parked (not active). The team pivoted on 2026-12-17 to focus on the voice platform with Yeshua, his brother, and his brother's wife ([Business](README.md)). Kept as reference if a separate US wellness venture is revived later.

## Value proposition and operating model

US health, fitness, and aesthetic businesses often spend thousands of dollars per month on social media ads and lose leads because staff take hours to reply to Instagram direct messages (DMs), Short Message Service (SMS) texts, WhatsApp messages, or missed calls. Combining paid ads, social content, instant artificial intelligence (AI) response, and live nearshore follow-up removes the gap between lead generation and booked appointments.

The operating model pairs software with human-in-the-loop nearshore execution across US time zones:

1. Traffic and brand: produce short-form social content and run Meta, Instagram, and TikTok paid ad campaigns targeting local US buyers.
2. Instant bilingual intake: connect ad leads, DMs, SMS, WhatsApp, and missed calls to the core platform so AI responds in English or Spanish in under 60 seconds using approved business facts.
3. Nearshore closing: bilingual operators in Mexico and Argentina monitor live conversations during US business hours, take over warm chats, follow up on open quotes, and book appointments into the client's calendar or Customer Relationship Management (CRM) tool.
4. Client transparency: give each business a branded portal showing leads, live transcripts, follow-up status, and automated quality assurance (QA) scores.

## Founding trio and responsibilities

Three co-founders split technology, outbound operations, and public brand authority without overlapping decision lanes. The table below assigns each founder's primary ownership.

| Founder | Location | Role | Core responsibilities |
|---|---|---|---|
| Yeshua | United States | Technical architect and platform owner | Core software architecture, AI guardrails, multi-tenant portal, channel and calendar integrations, cost controls, and US billing infrastructure |
| Leandro | Mexico | Operations, outbound sales, and growth engine | Daily US cold calling and outreach, social publishing cadence, paid ads execution, client onboarding, and managing Mexico/Argentina nearshore setters and video editors |
| Frankie | Playa del Carmen and Argentina | Brand face, wellness authority, and partnerships | On-camera authority content, nutrition and wellness domain playbooks, podcast and owner interviews, warm US and expat connections, and Argentina/Mexico talent sourcing |

Social media duties split cleanly so Leandro and Frankie do not step on each other: Frankie owns on-camera storytelling and relationships, while Leandro owns publishing consistency, distribution, outbound sales, and daily client delivery.

## Target US segments and compliance boundaries

US covered healthcare entities that handle Protected Health Information (PHI) trigger Health Insurance Portability and Accountability Act (HIPAA) obligations, including Business Associate Agreements (BAAs) across hosting, messaging, and AI vendors. Phase 1 avoids medical records completely by focusing on cash-pay wellness businesses and top-of-funnel marketing lead capture only (name, contact, service interest, and appointment slot).

The table below separates Phase 1 launch segments from Phase 2 expansion segments.

| Phase | Target US segments | Why it fits | Compliance scope |
|---|---|---|---|
| Phase 1 (launch) | Boutique gyms (Pilates, CrossFit, personal training, martial arts), high-ticket online nutrition and fitness coaches, cash-pay wellness and aesthetic studios (IV drips, cryotherapy, body contouring, laser) | High lead volume from Instagram ads, Frankie's nutrition background brings direct credibility, fast sales cycle | Non-HIPAA cash-pay marketing and scheduling only; no medical advice or PHI |
| Phase 2 (after BAA stack) | Medspas, cosmetic and implant dental practices, chiropractors, physical therapy, and functional medicine clinics | High lifetime patient value ($2,000–$15,000 US dollars [USD] per patient) and strong bilingual English/Spanish demand in Florida, Texas, California, and Arizona | Requires signed BAAs and HIPAA-compliant operational controls before onboarding |

Keep Venture B strictly US-facing from the first pilot so it never overlaps with Mexico local hospitality and voice receptionist clients documented in [Core platform licensing and multi-venture separation](platform-licensing-and-ventures.md).

## Proposed service packages and illustrative economics

All pricing below is a commercial hypothesis in USD; clients pay their Meta or Google ad spend directly on their own payment method so ad budgets never flow through agency accounts.

The table below outlines the two proposed monthly packages.

| Package | Hypothesis monthly price | Setup fee | Included scope |
|---|---|---|---|
| Growth + Smart Response | $2,500 USD/month | $500 USD | Meta/Instagram paid ads management, monthly short-form content package, 24/7 bilingual AI intake across Instagram DM, SMS, WhatsApp, and missed calls, US-hours nearshore monitoring, and branded client portal |
| Full Appointment Machine | $3,500–$4,500 USD/month | $750 USD | Everything in Growth + Smart Response, higher short-form video output, active nearshore setter outbound follow-up on warm and aged leads, and direct CRM/calendar booking (Mindbody, GoHighLevel, Calendly) |

To prevent founder burnout as client count passes three to four accounts, standardize niche ad creatives, hooks, and sector knowledge templates, and hire Mexico/Argentina nearshore setters and video editors.

The table below models illustrative monthly gross margin at 10 active US clients averaging $3,000 USD/month (unverified planning estimate).

| Line item | Assumption | Monthly USD |
|---|---|---:|
| Gross revenue | 10 clients × $3,000 USD average retainer | $30,000 |
| Nearshore setters/operators | 2 full-time Mexico/Argentina operators × $1,500 USD (5 accounts each with AI leverage) | −$3,000 |
| Nearshore creative and media support | 1–2 video editors / media-buying support × $1,500 USD | −$3,000 |
| AI, messaging, telephony, and hosting | Shared core platform plus text/voice API usage | −$1,000 |
| Estimated gross margin | Before founder draws, own ad spend, and taxes (~76%) | $23,000 |

## Platform reuse and MVP technical additions

The existing `Voice-agent-platform` codebase already provides roughly 80% of the required software: multi-tenant PostgreSQL with row-level security (RLS), the TanStack Start portal, roles and permissions, per-business branding, live Server-Sent Events (SSE) inbox, Follow-up Board, Knowledge tabs with unanswered-question detection, async QA scoring with hard-fail caps (such as blocking invented prices or unauthorized medical claims), cost guards, and Stripe billing.

Three focused additions turn the existing platform into a Minimum Viable Product (MVP) operator cockpit for Venture B (estimated 2–4 weeks of build work, gated on founder commitment):

1. Text channel adapters: ingest Twilio SMS and Meta Cloud application programming interface (API) webhooks (Instagram DM and WhatsApp) into the existing conversation and SSE stream tables.
2. Human-in-the-loop inbox controls: add a live reply composer, an AI-suggested draft button, and a pause-AI / human-takeover toggle inside the Live Inbox so nearshore setters can step into warm conversations smoothly.
3. Calendar and CRM booking tool: implement a booking and lead-push tool using the existing tool-call framework (Cal.com, Calendly, or GoHighLevel) and enable USD Stripe billing plans.

## Sixty-day validation sprint

Validate paid US demand before incorporating a new entity or committing to custom platform builds.

1. Weeks 1–2 (offer and demo): lock the Phase 1 US niche, ship the SMS/Instagram DM and human-takeover demo on the core platform, and produce a landing page plus 10 short demo videos for the venture's own social channels.
2. Weeks 3–6 (outbound and pilots): Leandro executes daily US outbound cold calls and DMs (target: 15–20 booked demos), Frankie activates warm wellness intros and authority content (target: 10 warm intros), and the trio closes 2–3 founding pilot clients at $1,500–$2,000 USD/month for 60 days in exchange for case studies.
3. Weeks 7–8 (delivery and formalization): founders operate the first 2–3 pilot accounts directly to refine playbooks; once $4,000–$6,000 USD/month in real recurring revenue is verified, formalize the legal structure, founder vesting, and license agreement defined in [Core platform licensing and multi-venture separation](platform-licensing-and-ventures.md), then hire the first nearshore operator.
