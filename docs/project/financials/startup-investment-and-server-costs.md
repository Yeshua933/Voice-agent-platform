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

**One-line:** Launching the Mexico voice receptionist with the live Lightsail deployment requires about $95–$170 US dollars (USD) (MXN 1,900–3,400) in initial cash investment and $20–$36 USD/month (MXN 400–720/month) in fixed server and phone-number overhead before per-minute call usage.

**Up:** [Financials](README.md) · [Project map](../README.md) · [Deploy plan](../infrastructure/deploy-plan.md).

**Status (2026-12-17):** Planning budget anchored to the live 4 GB Lightsail server upgraded on 2026-12-16 and list prices checked 2026-12-15. Currency uses 1 USD = MXN 19.93 (2026-12-16 mid-market rate from [Financials](README.md)). Replace estimates with measured bills after the first 10–20 live production calls. Review by 2027-02-15.

## Server and hosting costs

The production application (agent, portal, scoring worker, and PostgreSQL 17) runs on Amazon Web Services (AWS) Lightsail behind Traefik at `voice.whitetower.app`. Local measurements showed roughly 400 MB of random-access memory (RAM) used at idle across all four containers, so one shared server handles multiple small Mexican or US clients before needing an upgrade.

The table below compares today's shared server cost against dedicated server options as client volume grows.

| Hosting stage | Server specification | Monthly USD | Monthly MXN (approx.) | Capacity and notes |
|---|---|---:|---:|---|
| Shared host today (`firefly-iii-production-4gb`, upgraded 2026-12-16) | 4 GB RAM, 2 vCPU, 80 GB SSD ($24 total host; $12 incremental over prior 2 GB host) | $12 incremental ($24 full host) | MXN 239 (MXN 478 full) | Live today; ~1.8–2.1 GB free RAM; shared with Budget, Todo, and consulting sites |
| Dedicated starter server (when separating business hosting) | 2 GB RAM, 2 vCPU, 60 GB SSD Lightsail instance | $12 | MXN 239 | Enough for ~5–15 small local clients once separated from personal apps |
| Dedicated growth server | 4 GB RAM, 2 vCPU, 80 GB SSD Lightsail instance | $24 | MXN 478 | Comfortable headroom for ~20–50+ small clients with Postgres and worker |
| Automatic Lightsail snapshots (backups) | Daily automated disk snapshots | $2–$4 | MXN 40–80 | Recommended before routing paid customer calls; pair with nightly `pg_dump` |

## Initial cash investment (inversion inicial)

Because the software platform is already built and deployed, initial cash outlay covers only infrastructure, phone numbers, test call credits, and brand setup. Partner labor and later corporate formation are excluded.

The table below details the estimated Month 0–1 cash investment to launch Fumifaster and sell the first paying clients in Mexico.

| Item | Estimated USD | Estimated MXN | Timing and status |
|---|---:|---:|---|
| Lightsail server share (Month 1 + snapshots) | $14–$16 | MXN 280–320 | Active since 2026-12-16 ($12 incremental share + snapshots) |
| Twilio prepaid balance (initial upgrade) | $20 | MXN 399 | Already funded on 2026-12-02 (US test number $1.15/month active) |
| Twilio Mexico local number + extra minute buffer | $20–$30 | MXN 399–598 | Pending approval: $6.25/month local number + calling buffer |
| OpenAI Realtime API credit buffer (pilot + 20 test scenarios + hotel demos) | $25–$50 | MXN 498–997 | Pending spend limit setup ($5/day, $50/month cap); rotate key before 2027-01-01 |
| New brand domain name (`.com` via Cloudflare Registrar; optional `.mx`) | $12–$55 | MXN 239–1,096 | Pending [Naming, branding, and domains](../business/naming-branding-and-domains.md) (~$12/year `.com`; add ~$40/year if buying `.mx`) |
| Transactional email (Resend) | $0 | MXN 0 | Free tier covers up to 3,000 emails/month (100/day); verified 2026-12-16 |
| Basic brand graphics / video editing tools | $0–$20 | MXN 0–399 | Optional (Canva/CapCut free or starter tier) |
| **Total initial investment (bootstrap launch)** | **$91–$191** | **MXN 1,815–3,810** | Covers live launch, Fumifaster pilot, and first sales demos |

## Fixed monthly burn versus variable client costs

Separating fixed platform costs from per-client variable costs shows how quickly the business reaches break-even. Per-minute rates and competitor benchmarks are owned by [Financials](README.md).

The table below summarizes fixed monthly platform overhead (regardless of client count) and variable cost per active Mexican client.

| Cost category | Components | Monthly USD | Monthly MXN |
|---|---|---:|---:|
| Fixed platform overhead (bootstrap) | Shared Lightsail increment ($12) + snapshots ($3) + US demo number ($1.15) + Resend ($0) + domain amortized ($1–$4) | $17–$20 | MXN 340–400 |
| Fixed platform overhead (dedicated 4 GB server) | Dedicated Lightsail 4 GB ($24) + snapshots ($4) + demo number ($1.15) + domain ($4) + Resend Pro if needed ($0–$20) | $33–$53 | MXN 660–1,056 |
| Variable cost per Mexican client (150 min/month, Básico) | Mexico local number ($6.25) + 150 min × $0.064 planning rate ($9.60) | $15.85 | MXN 316 |
| Variable cost per Mexican client (400 min/month, Profesional) | Mexico local number ($6.25) + 400 min × $0.064 planning rate ($25.60) | $31.85 | MXN 635 |

Switching from TwiML Bin routing ($0.0140/min) to an Elastic Session Initiation Protocol (SIP) trunk ($0.0060/min) lowers Mexican call cost from $0.064/min (MXN 1.28/min) to $0.056/min (MXN 1.12/min). Actual OpenAI usage on the first 54-second call measured about $0.025/min, well below the $0.05/min planning assumption.

## Break-even and Phase 2 Mexico operating costs

Using the placeholder plan prices in [Financials](README.md) (after 16% Impuesto al Valor Agregado [IVA] and Stripe Mexico fees of 3.6% + MXN 3 + IVA):

- **Break-even on fixed costs:** At net contribution of roughly MXN 336/month on Básico (MXN 799) or MXN 591/month on Profesional (MXN 1,499), **1 to 2 paying clients** cover the entire shared server and fixed platform burn.
- **At 10 paying Mexican clients (mix averaging MXN 1,200/month IVA included):** Gross billings are ~MXN 12,000/month (~$602 USD); after IVA, Stripe, phone numbers, minutes, and a dedicated $24 server, net contribution before partner draws is roughly **MXN 4,500–5,500/month** (higher if entry pricing moves toward MXN 999–1,999/month, where competitors Vokey and Callbeat already sit).
- **Deferred Phase 2 formalization costs (do not spend before 3–5 paying clients):** Mexican Comprobante Fiscal Digital por Internet (CFDI) invoicing software (~MXN 300–600/month), Régimen Simplificado de Confianza (RESICO) accounting support (~MXN 1,000–2,000/month), and optional US Limited Liability Company (LLC) formation ($125–$300 one-time) if expanding to US billing.
