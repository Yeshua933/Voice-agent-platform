---
aliases:
  - startup investment
  - inversion inicial
  - server costs
  - cuanto nos costaria
  - Mexico launch budget
  - Lightsail hosting cost
  - revenue per customer
---

# Startup investment, fixed costs, and per-customer revenue plan

**One-line:** Launching in Mexico requires **$91–$188 USD (MXN 1,814–3,747)** total initial cash (**$32 USD** already funded; **$59–$156 USD** fresh cash needed) and **$16–$21 USD/month (MXN 322–428/month)** in fixed overhead—which **1–2 paying customers** cover, while each target-priced customer generates **MXN 500–2,282/month (MXN 6,000–27,380/year)** in net contribution.

**Up:** [Financials](README.md) · [Project map](../README.md) · [Deploy plan](../technical/infrastructure/deploy-plan.md).

**Status (2026-12-18):** Reconciled cost & per-customer revenue plan anchored to the live 4 GB Lightsail server (`voice.whitetower.app`), provider list prices checked 2026-12-15, and exchange rate `1 USD = MXN 19.93` (2026-12-16 mid-market rate from [Financials](README.md)). Replace planning voice rates (`$0.064/min`) with measured bills after the first 10–20 live production calls. Review by 2027-02-15.

---

## 1. Our costs: one-time launch cash (funded vs. fresh cash needed)

Because the platform, portal, and billing foundation are already built and deployed, initial cash covers only infrastructure, phone numbers, call credits, and brand setup (partner labor and later corporate formation are excluded).

### Already funded / active today

| Item | USD | MXN | Status |
|---|---:|---:|---|
| Lightsail 4 GB host upgrade (Month 1 incremental share) | $12 | MXN 239 | Active since 2026-12-16 (`firefly-iii-production-4gb`) |
| Twilio prepaid balance (initial account upgrade) | $20 | MXN 399 | Funded 2026-12-02 (US demo number `$1.15/mo` active) |
| **Subtotal already funded** | **$32** | **MXN 638** | **No new cash required** |

### Fresh cash still needed to launch (Months 0–1)

| Item | Estimated USD | Estimated MXN | Status and trigger |
|---|---:|---:|---|
| Lightsail automatic daily snapshots (Month 1) | $2–$4 | MXN 40–80 | Turn on before routing paid customer calls; pair with nightly `pg_dump` |
| Twilio Mexico local number (`$6.25/mo`) + calling buffer | $20–$30 | MXN 399–598 | Pending approval + Mexico regulatory bundle (no Twilio bundle fee; ~1–5 business days review) |
| OpenAI Realtime API credit buffer (Fumifaster pilot + 20 tests + hotel demos) | $25–$50 | MXN 498–997 | Set project budget limits (`$5/day`, `$50/month` cap); rotate key before 2027-01-01 |
| Brand domain (`.com` at Cloudflare Registrar; optional `.mx`) | $12–$52 | MXN 239–1,036 | Pending [Naming, branding, and domains](../design/naming-and-domains.md) (`~$12/yr` `.com`; `+$40/yr` if adding `.mx`) |
| Transactional email (Resend) | $0 | MXN 0 | Free tier covers up to 3,000 emails/month (100/day); verified 2026-12-16 |
| Optional brand / video starter tools (Canva, CapCut) | $0–$20 | MXN 0–399 | Only if paid templates/exports are needed for the first sales video |
| **Subtotal fresh cash needed** | **$59–$156** | **MXN 1,176–3,109** | **Minimum lean launch: $59 USD (MXN 1,176)** |
| **Total Month 0–1 launch budget (funded + fresh)** | **$91–$188** | **MXN 1,814–3,747** | Covers live Fumifaster pilot + Hoteles Brisa Nopal demos |

---

## 2. Our fixed monthly costs (server & platform overhead)

These costs stay fixed regardless of how many customers are active. The production stack (agent, portal, scoring worker, PostgreSQL 17) uses ~400 MB RAM at idle across all four containers.

| Fixed cost stage | Included components | Monthly USD | Monthly MXN | When to use |
|---|---|---:|---:|---|
| **Bootstrap (today — shared host)** | Shared 4 GB Lightsail increment (`$12`) + daily snapshots (`$2–$4`) + US demo number (`$1.15`) + Resend free (`$0`) + amortized domain (`$1–$4.33`) | **$16.15–$21.48** | **MXN 322–428** | Pilot and first 1–4 paying clients (~1.8–2.1 GB free RAM on host) |
| **Dedicated starter server** | Dedicated 2 GB Lightsail (`$12`) + snapshots (`$2–$3`) + demo number (`$1.15`) + domain (`$1–$4.33`) | **$16.15–$20.48** | **MXN 322–408** | Budget separation for ~5–15 small clients |
| **Dedicated growth server (recommended at 3–5 clients)** | Dedicated 4 GB Lightsail (`$24`) + snapshots (`$3–$4`) + demo number (`$1.15`) + domain (`$1–$4.33`) + Resend Pro if needed (`$0–$20`) | **$29.15–$53.48** | **MXN 581–1,066** | Full isolation from personal apps; ~20–50+ small clients |

*(Deferred Phase 2 formalization overhead—only add at 3–5+ paying clients: CFDI invoicing software `MXN 300–600/mo` and RESICO accounting `MXN 1,000–2,000/mo`.)*

---

## 3. Direct variable cost per customer

Every paying customer adds only their dedicated Mexican phone number(s) plus actual voice minutes consumed. Per-minute rates and competitor benchmarks are owned by [Financials](README.md).

| Variable line item | Unit cost (USD) | Unit cost (MXN) | Notes |
|---|---:|---:|---|
| Twilio Mexico local phone number | $6.25 / month | MXN 125 / month | Dedicated `+52` local number per line (use local, not `$15` mobile) |
| Voice call minute — **conservative planning rate** | $0.064 / min | MXN 1.28 / min | `$0.014` Twilio TwiML + `$0.050` OpenAI planning buffer |
| Voice call minute — **with Elastic SIP Trunk** | $0.056 / min | MXN 1.12 / min | Saves `MXN 0.16/min` when migrating off TwiML Bin |
| Voice call minute — **first measured live call** | $0.039 / min | MXN 0.78 / min | `$0.014` Twilio + `$0.025` measured OpenAI on 54 s test call |
| Optional portal AI assistant (`ai_assistant`, off by default) | $0 ($0.45 max/mo) | MXN 0 (MXN 9 max/mo) | `gpt-4.1-nano` (~`$0.21`/1,000 msgs; hard-capped at `100k` tok/day) |
| Optional AI call scoring (`scoring.ai_reviewer`, off by default) | $0 today | MXN 0 today | Rule-based scoring is free; enable AI scoring only as a paid add-on |

*(Any carrier forwarding fee on the client's existing Telmex/Telcel/Izzi line is paid by the client.)*

---

## 4. Revenue & profit plan per customer (monthly and annual)

All customer prices include **16% IVA**. Below is the exact per-customer P&L comparing **current code placeholders** (`MXN 799 / 1,499`) against **recommended Mexico commercial tiers** (`MXN 999 / 1,999 / 3,999`, including an **Empresa / Hotel** tier tailored to multi-property hospitality like Hoteles Brisa Nopal).

Calculations use the **conservative `$0.064/min` planning rate** and **Stripe Mexico fees (`3.6% + MXN 3 + IVA`)**:

### Step-by-step P&L for 1 customer (at 100% included minutes)

| Plan tier | Price billed (IVA incl.) | Less 16% IVA | Less Stripe MX fee | Net revenue | Direct cost (100% min) | **Net profit / mo (100% min)** | **Gross margin** | **Net profit / mo (SPEI 0% fee)** |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Básico** *(placeholder · 150 min · 1 line)* | MXN 799 | −MXN 110 | −MXN 37 | MXN 652 | −MXN 316 | **MXN 336** | 52% | MXN 373 (54%) |
| **Profesional** *(placeholder · 400 min · 1 line)* | MXN 1,499 | −MXN 207 | −MXN 66 | MXN 1,226 | −MXN 635 | **MXN 591** | 48% | MXN 657 (51%) |
| **Básico** *(target MX · 150 min · 1 line)* | **MXN 999** | −MXN 138 | −MXN 45 | MXN 816 | −MXN 316 | **MXN 500** | **61%** | MXN 545 (63%) |
| **Profesional** *(target MX · 400 min · 1 line)* | **MXN 1,999** | −MXN 276 | −MXN 87 | MXN 1,636 | −MXN 635 | **MXN 1,002** | **61%** | MXN 1,089 (63%) |
| **Empresa / Hotel** *(target MX · 900 min · 2 lines)* | **MXN 3,999** | −MXN 552 | −MXN 170 | MXN 3,277 | −MXN 1,397 | **MXN 1,880** | **57%** | MXN 2,050 (60%) |

### Realistic monthly & 12-month value of 1 customer

Most small businesses use ~65% of included minutes in a typical month (with occasional peak months hitting 100% or triggering profitable extra minutes).

| Plan tier | Profit / mo (worst-case 100% use) | Profit / mo (typical 65% use) | **Annual net profit / customer (100% → 65% use)** | **Annual USD / customer** |
|---|---:|---:|---:|---:|
| **Básico** (MXN 799 placeholder) | MXN 336 | MXN 403 | MXN 4,033 – MXN 4,836 | $202 – $243 / yr |
| **Profesional** (MXN 1,499 placeholder) | MXN 591 | MXN 770 | MXN 7,097 – MXN 9,240 | $356 – $464 / yr |
| **Básico** (MXN 999 target) | **MXN 500** | **MXN 567** | **MXN 6,001 – MXN 6,805** | **$301 – $341 / yr** |
| **Profesional** (MXN 1,999 target) | **MXN 1,002** | **MXN 1,180** | **MXN 12,019 – MXN 14,161** | **$603 – $711 / yr** |
| **Empresa / Hotel** (MXN 3,999 target) | **MXN 1,880** | **MXN 2,282** | **MXN 22,558 – MXN 27,380** | **$1,132 – $1,374 / yr** |

### High-margin expansion revenue per customer

- **Extra minutes (overage):** Priced at `MXN 4.00` (Básico) / `MXN 3.50` (Profesional) / `MXN 3.00` (Empresa) IVA included (`MXN 3.45 / 3.02 / 2.59` ex-IVA) against `MXN 1.28/min` planning cost (**51%–63% margin** on every extra minute).
- **Portal AI screen assistant (`ai_assistant` add-on):** Off by default; packaging it at **+MXN 199–299/month** against a **≤MXN 9/month** API ceiling delivers **~95%+ gross margin**.
- **Market positioning:** Competitors in Mexico already charge MXN 999 for 100 minutes (Vokey Starter) and MXN 1,290 for 200 minutes (Callbeat Basic). Moving from MXN 799 / 1,499 to **MXN 999 / 1,999** lifts profit per customer by **+49% on Básico** and **+70% on Profesional** while staying competitively priced.

---

## 5. Portfolio cash-flow plan: 0 to 25 paying customers

Assumes a conservative **60% Básico / 40% Profesional** mix (not even counting Empresa / Hotel accounts yet!), 100% minute usage at `$0.064/min`, Stripe Mexico fees, and step-ups from shared bootstrap hosting (`$18/mo` ≈ MXN 359) to a dedicated 4 GB server (`$30/mo` ≈ MXN 598 at 5–10 customers; `$50/mo` ≈ MXN 997 with Resend Pro at 25 customers). Figures are **monthly operating surplus before Phase 2 accounting/CFDI and partner draws**.

### Scenario A — Current placeholder pricing (MXN 799 / MXN 1,499)

| Active customers (mix) | Gross billings (IVA incl.) | Net after IVA & Stripe | Direct variable costs | Fixed infra | Monthly surplus (MXN) | Monthly surplus (USD) |
|---|---:|---:|---:|---:|---:|---:|
| **0 (pilot / pre-revenue)** | MXN 0 | MXN 0 | MXN 0 | MXN 359 | **−MXN 359** | **−$18** |
| **2 (1B / 1P) — Break-even** | MXN 2,298 | MXN 1,878 | MXN 951 | MXN 359 | **+MXN 568** | **+$28** |
| **5 (3B / 2P)** | MXN 5,395 | MXN 4,408 | MXN 2,218 | MXN 598 | **+MXN 1,592** | **+$80** |
| **10 (6B / 4P)** | MXN 10,790 | MXN 8,816 | MXN 4,436 | MXN 598 | **+MXN 3,782** | **+$190** |
| **25 (15B / 10P)** | MXN 26,975 | MXN 22,040 | MXN 11,090 | MXN 997 | **+MXN 9,953** | **+$499** |

### Scenario B — Target Mexico pricing (MXN 999 / MXN 1,999)

| Active customers (mix) | Gross billings (IVA incl.) | Net after IVA & Stripe | Direct variable costs | Fixed infra | Monthly surplus (MXN) | Monthly surplus (USD) |
|---|---:|---:|---:|---:|---:|---:|
| **0 (pilot / pre-revenue)** | MXN 0 | MXN 0 | MXN 0 | MXN 359 | **−MXN 359** | **−$18** |
| **2 (1B / 1P) — Break-even** | MXN 2,998 | MXN 2,452 | MXN 951 | MXN 359 | **+MXN 1,142** | **+$57** |
| **5 (3B / 2P)** | MXN 6,995 | MXN 5,720 | MXN 2,218 | MXN 598 | **+MXN 2,904** | **+$146** |
| **10 (6B / 4P)** | MXN 13,990 | MXN 11,440 | MXN 4,436 | MXN 598 | **+MXN 6,406** | **+$321** |
| **25 (15B / 10P)** | MXN 34,975 | MXN 28,600 | MXN 11,090 | MXN 997 | **+MXN 16,513** | **+$829** |

*Upside levers:* Landing just **2 Empresa / Hotel** accounts (`MXN 3,999/mo`) adds **+MXN 3,760–4,564/month** in net profit on its own. And if measured OpenAI cost stays near `$0.039/min` instead of `$0.064/min`, monthly surplus at 25 customers increases by an additional **~MXN 3,125/month (~+$157 USD/month)**.

---

## 6. Spend gates (when to spend what)

Unlock each cost tier only after hitting its revenue milestone:

| Gate | Trigger milestone | Authorized spend |
|---|---|---|
| **Gate 0 — Pilot & demos (now)** | Fumifaster pilot + Hoteles Brisa Nopal demos | **$59–$156 fresh cash:** Lightsail snapshots, Mexico local Twilio number + regulatory bundle, OpenAI credit buffer (`$5/day` & `$50/mo` cap), `.com` brand domain |
| **Gate 1 — Break-even (1–2 paying customers)** | First signed client billing live | Fixed bootstrap burn (`$16–$21/mo`) is covered; lock commercial pricing (gate G1) at MXN 999 / MXN 1,999 / MXN 3,999 using measured call logs |
| **Gate 2 — Separate & formalize (3–5 paying customers)** | Stable recurring revenue | Move to dedicated 4 GB Lightsail (`$24/mo`), add CFDI invoicing (`MXN 300–600/mo`) and RESICO accounting (`MXN 1,000–2,000/mo`) |
| **Gate 3 — Optimize margin (10+ paying customers)** | Proven call volume & retention | Migrate Twilio TwiML Bin → Elastic SIP Trunk (`−MXN 0.16/min`), launch `ai_assistant` / `scoring.ai_reviewer` paid add-ons, and evaluate optional US LLC (`$125–$300` one-time) only if expanding to US billing |
