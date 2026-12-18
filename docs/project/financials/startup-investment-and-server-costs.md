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

**One-line:** The software is already built and running—we only need **$57–$132 USD (MXN 1,136–2,631)** across **3 remaining items** to launch in Mexico, plus **$16–$21 USD/month (MXN 322–428/month)** in fixed server costs that **1 paying customer** already covers.

**Up:** [Financials](README.md) · [Project map](../README.md) · [Deploy plan](../technical/infrastructure/deploy-plan.md).

**Status (2026-12-18):** Plain-language launch budget and revenue plan anchored to the live 4 GB Lightsail server (`voice.whitetower.app`), provider prices checked 2026-12-15, and exchange rate `1 USD = MXN 19.93` (2026-12-16 mid-market rate from [Financials](README.md)). Replace conservative voice rates (`$0.064/min`) with real invoices after the first 10–20 live calls. Review by 2027-02-15.

## Quick summary

- **Already paid & live (`$32 USD` / `MXN 638`):** Server running + initial Twilio balance. No need to spend this again.
- **Remaining cash to launch (only 3 items):** **`$57–$132 USD` (`MXN 1,136–2,631`)** total — about **`$29–$66 USD` (`MXN 568–1,316`) each** if split 50/50.
- **Monthly fixed cost to stay online:** **`$16–$21 USD/month` (`MXN 322–428/month`)** — covered as soon as we sign **1 paying client**.
- **Net profit per paying client:** **`MXN 500–2,282/month`** (`MXN 6,000–27,380/year`) after IVA, card fees, phone line, and AI minutes.

---

## 1. What we still need to invest to launch (3 items)

Because the platform, portal, and AI receptionist are already built and online, these are the **only 3 remaining purchases** needed to run the live Fumifaster pilot and pitch local hotels:

| What we need | Estimated USD | Estimated MXN | Status and next step |
|---|---:|---:|---|
| **Twilio Mexico local number (`$6.25/mo`) + calling buffer** | $20–$30 | MXN 399–598 | Pending approval + Mexico regulatory bundle (no extra Twilio fee; ~1–5 business days review) |
| **OpenAI Realtime API credit buffer** (Fumifaster pilot + 20 tests + hotel demos) | $25–$50 | MXN 498–997 | Set spend limits (`$5/day`, `$50/month` cap); rotate key before 2027-01-01 |
| **Brand domain** (`.com` at Cloudflare Registrar; `.mx` optional) | $12–$52 | MXN 239–1,036 | Pending [Naming, branding, and domains](../design/naming-and-domains.md) (`~$12/yr` for `.com`; `+$40/yr` if adding `.mx`) |
| **Total remaining to launch** | **$57–$132** | **MXN 1,136–2,631** | **Lean launch (`.com` only): `$57 USD` (MXN 1,136)** |

*If split 50/50:* **`~$29–$66 USD` (`MXN 568–1,316`) per person** — with `$29 USD` (`MXN 568`) each covering the lean launch.

*(Already paid & active — **$32 USD / MXN 638** total, no new cash needed: Lightsail 4 GB server Month 1 share `$12` active since 2026-12-16 + initial Twilio prepaid balance `$20` funded 2026-12-02 with US demo number `$1.15/mo`. Transactional email on Resend is `$0` on the free tier up to 3,000 emails/month.)*

---

## 2. Fixed monthly costs (to keep the platform running)

These costs stay the same whether we have 1 client or 10. We start on our lean shared server and only upgrade once paying clients easily cover it:

| Stage | What is included | Monthly USD | Monthly MXN | When to use |
|---|---|---:|---:|---|
| **Today — Lean start** | Shared 4 GB server share (`$12`) + daily backups (`$2–$4`) + US demo number (`$1.15`) + Resend free (`$0`) + domain (`$1–$4.33/mo` amortized) | **$16–$21** | **MXN 322–428** | Pilot and first 1–4 paying clients |
| **Growth — Dedicated server** | Dedicated 4 GB Lightsail (`$24`) + daily backups (`$3–$4`) + demo number (`$1.15`) + domain (`$1–$4.33`) + Resend Pro if needed (`$0–$20`) | **$29–$53** | **MXN 581–1,066** | Recommended at 3–5+ paying clients (supports ~20–50+ small clients) |

*(Only add formalization overhead once we have 3–5+ paying clients: CFDI invoicing software `MXN 300–600/mo` and RESICO accounting `MXN 1,000–2,000/mo`.)*

---

## 3. Direct cost per new client (paid only when a client signs)

Every paying client only adds their own Mexican phone number plus the voice minutes their callers actually use:

| Item | Cost (USD) | Cost (MXN) | Notes |
|---|---:|---:|---|
| Dedicated Mexican local phone number (`+52`) | $6.25 / mo | MXN 125 / mo | Always use local Twilio numbers (not `$15` mobile) |
| Voice minutes — **conservative planning rate** | $0.064 / min | MXN 1.28 / min | `$0.014` Twilio + `$0.050` OpenAI buffer (`$0.056/min` with Elastic SIP Trunk) |
| Voice minutes — **first live call measured** | $0.039 / min | MXN 0.78 / min | Real test call came in ~39% cheaper than our planning buffer |

*(Any call-forwarding fee on the client's existing Telmex/Telcel/Izzi line is paid by the client. Optional portal AI assistant `ai_assistant` is off by default and capped at ≤MXN 9/month; rule-based call scoring is free.)*

---

## 4. What we earn per paying client (monthly & annual)

Prices below are our **recommended Mexico commercial tiers** (see [How to choose the right package prices](../business/choosing-package-prices.md)) with **16% IVA included**, calculated using the conservative `$0.064/min` voice rate and Stripe Mexico card fees (`3.6% + MXN 3 + IVA`):

| Plan | Price billed (IVA incl.) | After IVA & Stripe | Direct cost (100% min) | **Net profit / mo (worst case 100% min)** | **Net profit / mo (typical 65% min)** | **Annual profit / client** |
|---|---:|---:|---:|---:|---:|---:|
| **Básico** *(150 min · 1 line)* | **MXN 999** | MXN 816 | −MXN 316 | **MXN 500** *(61%)* | **MXN 567** | **MXN 6,001–6,805** (`$301–$341`) |
| **Profesional** *(400 min · 1 line)* | **MXN 1,999** | MXN 1,636 | −MXN 635 | **MXN 1,002** *(61%)* | **MXN 1,180** | **MXN 12,019–14,161** (`$603–$711`) |
| **Empresa / Hotel** *(900 min · 2 lines)* | **MXN 3,999** | MXN 3,277 | −MXN 1,397 | **MXN 1,880** *(57%)* | **MXN 2,282** | **MXN 22,558–27,380** (`$1,132–$1,374`) |

- **SPEI bank transfers** save the Stripe fee, adding **+MXN 45 to +MXN 170/month** in extra profit per client.
- **Extra minutes** (`MXN 3.00–4.00/min` IVA incl.) carry a **51%–63% margin**; the optional **AI screen assistant add-on** (`+MXN 199–299/mo`) carries **~95%+ margin**.
- *(Note: current placeholder prices in code of MXN 799 / 1,499 yield MXN 336 / 591 net profit/month; moving to MXN 999 / 1,999 lifts profit by +49% to +70% while staying below or equal to Mexico competitors.)*

---

## 5. Growth snapshot: 0 to 25 paying clients

Assumes a simple **60% Básico (`MXN 999`) / 40% Profesional (`MXN 1,999`)** mix, worst-case 100% minute usage, Stripe card fees, and upgrading to a dedicated server at 5+ clients (before Phase 2 accounting/CFDI and partner draws):

| Active clients | Monthly billings (IVA incl.) | Net after IVA & Stripe | Client direct costs | Fixed server | **Monthly profit (MXN)** | **Monthly profit (USD)** |
|---|---:|---:|---:|---:|---:|---:|
| **0 (pilot)** | MXN 0 | MXN 0 | MXN 0 | MXN 359 | **−MXN 359** | **−$18** |
| **2 (1B / 1P) — Break-even** | MXN 2,998 | MXN 2,452 | MXN 951 | MXN 359 | **+MXN 1,142** | **+$57** |
| **5 (3B / 2P)** | MXN 6,995 | MXN 5,720 | MXN 2,218 | MXN 598 | **+MXN 2,904** | **+$146** |
| **10 (6B / 4P)** | MXN 13,990 | MXN 11,440 | MXN 4,436 | MXN 598 | **+MXN 6,406** | **+$321** |
| **25 (15B / 10P)** | MXN 34,975 | MXN 28,600 | MXN 11,090 | MXN 997 | **+MXN 16,513** | **+$829** |

*Upside:* Signing just **2 Empresa / Hotel** accounts (`MXN 3,999/mo`) adds **+MXN 3,760–4,564/month** in net profit on its own. And if real OpenAI voice cost stays near our measured `$0.039/min`, profit at 25 clients increases by another **~MXN 3,125/month (~+$157 USD/mo)**.

---

## 6. Simple spend gates (when to spend what)

We only unlock the next expense once revenue justifies it:

| Stage | Milestone | Spend unlocked |
|---|---|---|
| **Now — Launch pilot & demos** | Fumifaster pilot + Hoteles Brisa Nopal demos | **`$57–$132` (`MXN 1,136–2,631`)** for the 3 launch items: Mexico Twilio number + buffer, OpenAI credit buffer, and brand domain |
| **1–2 paying clients** | First paying customers live | Fixed monthly cost (`MXN 322–428/mo`) is already covered; confirm commercial prices from measured call logs |
| **3–5 paying clients** | Steady monthly recurring revenue | Move to dedicated 4 GB server (`$24/mo`), add CFDI invoicing (`MXN 300–600/mo`) and RESICO accounting (`MXN 1,000–2,000/mo`) |
| **10+ paying clients** | Proven call volume & retention | Migrate Twilio to Elastic SIP Trunk (`−MXN 0.16/min`), offer paid AI add-ons, and evaluate a US LLC (`$125–$300` one-time) only if billing US clients |
