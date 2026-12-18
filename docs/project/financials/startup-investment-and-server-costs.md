---
aliases:
  - startup investment
  - inversion inicial
  - server costs
  - cuanto nos costaria
  - Mexico launch budget
  - Lightsail hosting cost
---

# Startup investment, server costs, and Mexico launch budget

**One-line:** Launching the Mexico voice receptionist on the live Lightsail deployment requires **$91–$188 USD (MXN 1,814–3,747)** total initial cash—of which **$32 USD (MXN 638)** is already funded and **$59–$156 USD (MXN 1,176–3,109)** is fresh cash still needed—with **$16–$21 USD/month (MXN 322–428/month)** in bootstrap fixed overhead covered by the first **1–2 paying clients**.

**Up:** [Financials](README.md) · [Project map](../README.md) · [Deploy plan](../technical/infrastructure/deploy-plan.md).

**Status (2026-12-18):** Reconciled working launch budget anchored to the live 4 GB Lightsail server (`voice.whitetower.app`), list prices checked 2026-12-15, and exchange rate `1 USD = MXN 19.93` (2026-12-16 mid-market rate from [Financials](README.md)). Replace planning rates (`$0.064/min`) with measured bills after the first 10–20 live production calls. Review by 2027-02-15.

## 1. Initial cash investment: already funded vs. fresh cash needed

Because the core software platform, portal, and billing foundations are already built and deployed, initial cash covers only hosting, phone numbers, call credits, and brand setup (partner labor and later corporate formation are excluded).

### Already funded / active today

| Item | USD | MXN | Status |
|---|---:|---:|---|
| Lightsail 4 GB host upgrade (Month 1 incremental share) | $12 | MXN 239 | Active since 2026-12-16 (`firefly-iii-production-4gb`) |
| Twilio prepaid account balance (initial upgrade) | $20 | MXN 399 | Funded 2026-12-02 (US demo number `$1.15/mo` active) |
| **Subtotal already funded** | **$32** | **MXN 638** | **No new cash required** |

### Fresh cash still needed to launch (Months 0–1)

| Item | Estimated USD | Estimated MXN | Status and trigger |
|---|---:|---:|---|
| Lightsail automatic daily snapshots (Month 1) | $2–$4 | MXN 40–80 | Enable before routing paid customer calls; pair with nightly `pg_dump` |
| Twilio Mexico local number (`$6.25/mo`) + calling buffer | $20–$30 | MXN 399–598 | Pending approval + Mexico regulatory bundle (no Twilio bundle fee; ~1–5 business days review) |
| OpenAI Realtime API credit buffer (Fumifaster pilot + 20 tests + hotel demos) | $25–$50 | MXN 498–997 | Set project budget limits (`$5/day`, `$50/month` cap); rotate key before 2027-01-01 |
| Brand domain (`.com` at Cloudflare Registrar; optional `.mx`) | $12–$52 | MXN 239–1,036 | Pending [Naming, branding, and domains](../design/naming-and-domains.md) (`~$12/yr` `.com`; `+$40/yr` if adding `.mx`) |
| Transactional email (Resend) | $0 | MXN 0 | Free tier covers up to 3,000 emails/month (100/day); verified 2026-12-16 |
| Optional brand / video starter tools (Canva, CapCut) | $0–$20 | MXN 0–399 | Only if paid templates/exports are needed for the first sales video |
| **Subtotal fresh cash needed** | **$59–$156** | **MXN 1,176–3,109** | **Minimum lean launch: $59 USD (MXN 1,176)** |
| **Total Month 0–1 launch budget (funded + fresh)** | **$91–$188** | **MXN 1,814–3,747** | Covers live Fumifaster pilot + Hoteles Brisa Nopal demos |

## 2. Server and hosting tiers

The production stack (agent, portal, scoring worker, and PostgreSQL 17) runs in Docker on AWS Lightsail behind Traefik/Caddy at `voice.whitetower.app`, using roughly 400 MB RAM at idle across all four containers.

| Hosting stage | Server specification | Monthly USD | Monthly MXN | Capacity and trigger |
|---|---|---:|---:|---|
| **Shared host (today)** | 4 GB RAM, 2 vCPU, 80 GB SSD (`$24` total host; `$12` incremental share over prior 2 GB host) | $12 incremental ($24 full) | MXN 239 (MXN 478 full) | Live today (~1.8–2.1 GB free RAM); ideal for pilot and first 1–4 clients |
| **Dedicated starter** | 2 GB RAM, 2 vCPU, 60 GB SSD Lightsail instance | $12 | MXN 239 | ~5–15 small local clients if keeping server cost minimal after separation |
| **Dedicated growth (recommended at 3–5 clients)** | 4 GB RAM, 2 vCPU, 80 GB SSD Lightsail instance | $24 | MXN 478 | Clean isolation from personal apps; ~20–50+ small clients with Postgres and worker |
| **Automatic daily snapshots** | Lightsail automated disk snapshots | $2–$4 | MXN 40–80 | Mandatory before paid customer traffic; pair with nightly `pg_dump` |

## 3. Fixed monthly burn vs. variable client costs

Per-minute voice rates and Mexican competitor benchmarks are owned by [Financials](README.md).

| Cost category | Components | Monthly USD | Monthly MXN |
|---|---|---:|---:|
| **Fixed overhead — Bootstrap** | Shared Lightsail increment (`$12`) + snapshots (`$2–$4`) + US demo number (`$1.15`) + Resend (`$0`) + domain amortized (`$1–$4.33`) | **$16.15–$21.48** | **MXN 322–428** |
| **Fixed overhead — Dedicated 4 GB** | Dedicated Lightsail 4 GB (`$24`) + snapshots (`$3–$4`) + US demo number (`$1.15`) + domain (`$1–$4.33`) + Resend Pro if needed (`$0–$20`) | **$29.15–$53.48** | **MXN 581–1,066** |
| **Variable per client — Básico (150 min)** | Mexico local number (`$6.25`) + 150 min × `$0.064` planning rate (`$9.60`) | **$15.85** | **MXN 316** |
| **Variable per client — Profesional (400 min)** | Mexico local number (`$6.25`) + 400 min × `$0.064` planning rate (`$25.60`) | **$31.85** | **MXN 635** |
| **Optional add-on — Portal AI assistant (`ai_assistant`)** | Off by default for clients; `gpt-4.1-nano` (~`$0.21`/1,000 msgs; `100k` tok/day cap) | **$0 ($0.45 max if enabled)** | **MXN 0 (MXN 9 max)** |
| **Optional add-on — AI call scoring (`scoring.ai_reviewer`)** | Off by default (`$0` rule-based checks today); enable only as a paid add-on (gate D4) | **$0 today** | **MXN 0 today** |

**Key margin levers (not yet banked in the conservative tables below):**

- **Measured vs. planning AI rate:** The first 54-second call measured **`$0.025/min`** on OpenAI (`$0.039/min` total with Twilio TwiML = `MXN 0.78/min`) versus our conservative **`$0.050/min`** planning buffer (`$0.064/min` total = `MXN 1.28/min`). If real calls stay near `$0.039/min`, variable cost drops by **MXN 75/mo** on Básico and **MXN 200/mo** on Profesional.
- **Elastic SIP Trunk vs. TwiML Bin:** Switching Twilio routing from TwiML Bin (`$0.0140/min`) to an Elastic SIP Trunk (`$0.0060/min`) saves `$0.008/min` (`MXN 0.16/min`), or **MXN 24/mo** on Básico and **MXN 64/mo** on Profesional.
- **SPEI vs. Stripe Mexico:** Stripe charges `3.6% + MXN 3 + IVA` (~MXN 37–87/client/month). Collecting via Mexican SPEI bank transfer avoids card processing fees entirely. *(Client carrier forwarding fees on their own Telmex/Telcel/Izzi line, if any, are paid by the client.)*

## 4. Unit economics: placeholders vs. market-aligned Mexico pricing

All plan prices below are **IVA included (16%)**, evaluated at full minute utilization using the conservative **`$0.064/min`** planning rate and Stripe Mexico card fees.

| Plan tier | Monthly price (IVA incl.) | Minutes | Net revenue (after IVA & Stripe) | Direct variable cost | Contribution / client (Stripe) | Margin (Stripe) | Contribution / client (SPEI) |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Básico (current placeholder)** | MXN 799 | 150 | MXN 652 | MXN 316 | **MXN 336** | 52% | MXN 373 (54%) |
| **Profesional (current placeholder)** | MXN 1,499 | 400 | MXN 1,226 | MXN 635 | **MXN 591** | 48% | MXN 657 (51%) |
| **Básico (market-aligned target)** | MXN 999 | 150 | MXN 816 | MXN 316 | **MXN 500** | 61% | MXN 545 (63%) |
| **Profesional (market-aligned target)** | MXN 1,999 | 400 | MXN 1,636 | MXN 635 | **MXN 1,002** | 61% | MXN 1,089 (63%) |

*Why market-aligned pricing matters:* Competitors in Mexico already charge MXN 999 for 100 minutes (Vokey Starter) and MXN 1,290 for 200 minutes (Callbeat Basic). Moving from placeholder pricing to **MXN 999 / MXN 1,999** lifts contribution margin by **+49% on Básico** and **+70% on Profesional** while staying competitively priced.

## 5. Cash-flow runway: 0 to 25 paying clients

Assumes a **60% Básico / 40% Profesional** client mix, conservative **`$0.064/min`** full minute usage, Stripe Mexico fees, and step-ups from shared bootstrap hosting (`$18/mo` ≈ MXN 359) to a dedicated 4 GB server (`$30/mo` ≈ MXN 598 at 5–10 clients; `$50/mo` ≈ MXN 997 with Resend Pro at 25 clients). Figures are **monthly operating surplus before Phase 2 accounting/CFDI and partner draws**.

### Scenario A — Current placeholder pricing (MXN 799 / MXN 1,499)

| Active clients (mix) | Gross billings (IVA incl.) | Net after IVA & Stripe | Direct variable costs | Fixed infra | Monthly surplus (MXN) | Monthly surplus (USD) |
|---|---:|---:|---:|---:|---:|---:|
| **0 (pilot / pre-revenue)** | MXN 0 | MXN 0 | MXN 0 | MXN 359 | **−MXN 359** | **−$18** |
| **2 (1B / 1P) — Break-even** | MXN 2,298 | MXN 1,878 | MXN 951 | MXN 359 | **+MXN 568** | **+$28** |
| **5 (3B / 2P)** | MXN 5,395 | MXN 4,408 | MXN 2,218 | MXN 598 | **+MXN 1,592** | **+$80** |
| **10 (6B / 4P)** | MXN 10,790 | MXN 8,816 | MXN 4,436 | MXN 598 | **+MXN 3,782** | **+$190** |
| **25 (15B / 10P)** | MXN 26,975 | MXN 22,040 | MXN 11,090 | MXN 997 | **+MXN 9,953** | **+$499** |

### Scenario B — Market-aligned Mexico pricing (MXN 999 / MXN 1,999)

| Active clients (mix) | Gross billings (IVA incl.) | Net after IVA & Stripe | Direct variable costs | Fixed infra | Monthly surplus (MXN) | Monthly surplus (USD) |
|---|---:|---:|---:|---:|---:|---:|
| **0 (pilot / pre-revenue)** | MXN 0 | MXN 0 | MXN 0 | MXN 359 | **−MXN 359** | **−$18** |
| **2 (1B / 1P) — Break-even** | MXN 2,998 | MXN 2,452 | MXN 951 | MXN 359 | **+MXN 1,142** | **+$57** |
| **5 (3B / 2P)** | MXN 6,995 | MXN 5,720 | MXN 2,218 | MXN 598 | **+MXN 2,904** | **+$146** |
| **10 (6B / 4P)** | MXN 13,990 | MXN 11,440 | MXN 4,436 | MXN 598 | **+MXN 6,406** | **+$321** |
| **25 (15B / 10P)** | MXN 34,975 | MXN 28,600 | MXN 11,090 | MXN 997 | **+MXN 16,513** | **+$829** |

*(Upside check: at 25 clients, if measured OpenAI cost holds near `$0.039/min` instead of `$0.064/min`, monthly surplus rises by an additional **~MXN 3,125/month (~$157 USD/month)**.)*

## 6. Spend gates (when to spend what)

Do not spend ahead of revenue traction. Unlock each cost tier only when its milestone is met:

| Gate | Trigger milestone | Authorized spend |
|---|---|---|
| **Gate 0 — Pilot & demos (now)** | Controlled Fumifaster pilot + Hoteles Brisa Nopal demos | **$59–$156 fresh cash:** Lightsail snapshots, Mexico local Twilio number + regulatory bundle, OpenAI credit buffer with `$5/day` & `$50/mo` cap, `.com` brand domain |
| **Gate 1 — Break-even (1–2 paying clients)** | First signed client billing live | Fixed bootstrap burn (`$16–$21/mo`) is covered; validate real pricing (gate G1) toward MXN 999 / MXN 1,999 using measured call logs |
| **Gate 2 — Separate & formalize (3–5 paying clients)** | Consistent monthly recurring revenue | Move to dedicated 4 GB Lightsail (`$24/mo`), add CFDI invoicing software (`MXN 300–600/mo`) and RESICO accounting (`MXN 1,000–2,000/mo`) |
| **Gate 3 — Margin optimization (10+ paying clients)** | Proven call volume & retention | Migrate Twilio TwiML Bin → Elastic SIP Trunk (`−MXN 0.16/min`), package `ai_assistant` / `scoring.ai_reviewer` as paid add-ons, and evaluate optional US LLC (`$125–$300` one-time) only if expanding to US billing |
