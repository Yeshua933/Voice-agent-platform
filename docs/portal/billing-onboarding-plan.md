---
aliases: [billing plan, subscriptions, payments, pricing model, Stripe, onboarding plan, client onboarding, sign-up, trial]
reviewed: 2026-12-04
---

# Billing and onboarding plan: plans, usage, payments and getting a business live

**One-line:** a 15-iteration loop that adds a cost guard for the platform, subscription plans with included minutes and overage, usage metering, payments through Stripe in test mode, a subscription lifecycle tied to suspension, a translation layer that each business can configure (Spanish first), and a guided onboarding from first contact to the first real call.

**Up:** [Platform UI plan](platform-ui-plan.md) (done 2026-12-04). This loop builds on its roles, feature switches, settings area and admin console.

**Status (2026-12-04):** `plan`, in progress; gates G1–G8 set to their defaults by the owner on 2026-12-04. Changed the same day at the owner's request: B9 makes language a configuration per business and per location; the **no-surprise rules** below were added for clients and for the platform, with a new first iteration (B0, cost guard) and gates G7–G8. Taking real money is blocked by owner gates G1 and G2 (prices, legal and tax); everything else can be built and tested in test mode.

## What this plan assumes from earlier decisions

The vault notes already settle these points, so the plan follows them:

- **Market and currency:** Mexican small businesses, priced in **MXN** (`voice-agent-platform/financials/README.md`).
- **Shape of the price:** a monthly package with **included minutes plus a per-minute overage**, possibly a setup charge; never "unlimited calls" (financials).
- **Packages are hypotheses:** Basic, Professional, Advanced; prices not set (`voice-agent-platform/business/README.md`).
- **Who onboards clients:** the business partner owns sales and client onboarding, so onboarding must work **assisted first** (staff set it up with the client) and self-serve later.
- **No paid customers yet:** legal and tax structure and the partnership agreement must be documented before charging anyone (business notes).

## The model in short

- **Simple to read.** One monthly price per plan, a number of included minutes and one price per extra minute. No setup fee unless the owner sets one in G1, no cancellation fee, and every price shown with tax included.
- **Plans are data, not code.** A plan has a monthly price in MXN, included minutes, an overage rate per minute, limits (phone numbers, team seats) and the features it turns on. Changing prices never needs a deploy.
- **Plans grant features.** A plan's features become the defaults for its businesses. Decision order for any feature: platform kill switch, then the business's own setting (set by staff), then the **plan**, then the catalog default.
- **Usage is minutes.** Each call's billable minutes come from its start and end (rounded up per started minute, like Twilio). Businesses see minutes, never our costs (gate D3 still holds).
- **Stripe does the money.** Checkout to subscribe, the Customer Portal to change card or see invoices, Billing meters for overage. Our database keeps the subscription state from Stripe's signed webhooks; the portal never trusts the browser about payment.
- **Not paying suspends calls, not data.** Past due starts a grace period; after it, the business is suspended with reason "billing" (the P8 suspension), its portal stays readable, and paying reactivates it at once.

![State diagram of a subscription: a free trial with no card either ends canceled or becomes active once a plan is confirmed with a card; a failed payment moves active to past due, a 7-day grace period to suspended, and 30 more unpaid days to canceled; paying returns to active; suspended refuses calls but keeps the portal readable.](diagrams/subscription-lifecycle.svg)

*Implemented in B7 and checked 2026-12-04 with the fake Stripe (every arrow). Source: [subscription-lifecycle.mmd](diagrams/subscription-lifecycle.mmd).*

## No surprise charges for clients

A business should never pay something it did not see coming. These rules are part of the iterations, not extras.

The table below lists each rule, what the business sees, and the iteration that builds it.

| Rule | What the business sees | Built in |
|---|---|---|
| The trial never turns into a charge on its own | Before the trial ends: "Your trial ends on 18 Dec. Choose a plan to keep your agent answering." Without a choice, calls pause; nothing is charged | B7 |
| Every charge is shown before it is confirmed | Starting or changing a plan shows the exact amount today and from next month, with tax, and needs a click on "Confirm and pay MXN …" | B5 |
| Extra minutes have a limit the owner sets | A **monthly limit for extra minutes** (default: the platform's G7 default), shown on the Billing page; the owner can lower it to zero | B5, B6 |
| Warnings before limits | In-app and by email at 80% and 100% of included minutes, and at 80% of the extra-minutes limit | B2, B8 |
| What happens at the limit is predictable | When included minutes plus the extra-minutes limit are used up, no more minutes are charged that month; calls follow the G7 behaviour | B6 |
| The next bill is never a mystery | The Billing page always shows "Next bill on 1 Jan: MXN … (plan) + MXN … (extra minutes so far)" | B5 |
| Downgrades and cancellation are simple | Downgrades and cancellation take effect at the end of the paid month, with no fee; upgrades start now and show the difference first | B5, B7 |
| Price changes need notice | A new price applies to existing businesses only after 30 days' notice by email and in the portal; until then they keep their price | B1, B7 |
| Unusual usage is held, not billed | A day with many times the business's usual minutes (for example a loop of spam calls) holds the extra-minute charge for staff review and tells the owner | B6 |
| Mistakes are easy to put right | Staff can credit or refund from the console (audited, with a reason), and the owner sees the credit on the next bill | B6 |

## No surprise costs for the platform

OpenAI, Twilio and Stripe bill the platform as calls happen, whatever the clients pay. These guards keep that predictable for the owner.

The table below lists each guard and where it lives.

| Guard | What it does | Built in |
|---|---|---|
| Platform budget | A daily and a monthly cost limit across all businesses (G8). Alerts to platform owners at 50%, 80% and 100%; at 100% the platform can stop accepting new calls (choice in G8) | B0 |
| Per-business cost check | If one business's cost this month passes its plan price (or a set amount for pilots), platform owners are alerted, so a plan that loses money is seen early | B0 |
| Longest call | A maximum call length (default 15 minutes): the agent says goodbye and hangs up, so a stuck or abusive call cannot run for hours | B0 |
| Repeated callers | Many short calls from the same number in a few minutes are refused after a limit, so spam cannot run up minutes | B0 |
| Paid extras stay off | Features that cost money per call (the AI reviewer) stay off until a plan includes them, and buying phone numbers stays off until G5 | B1, B12 |
| Provider limits | A checklist in the console's Configuration page for the limits only the owner can set at each provider: OpenAI project budget, Twilio balance and auto-recharge, Stripe fee settings. The portal shows whether each was confirmed | B0 |
| Margin view | Revenue against cost per business and per month, so prices can be checked against real usage before G1 is final | B6 |

![Flowchart of a business's minutes in a month: included minutes, warnings at 80% and 100%, extra minutes up to the owner's limit with a warning at 80% of it, then no more charges and the G7 behaviour; unusual days are held for review.](diagrams/minutes-and-charges.svg)

*Planned. Source: [minutes-and-charges.mmd](diagrams/minutes-and-charges.mmd).*

## Recommendations behind the choices

- **Stripe over Mercado Pago.** Stripe operates in Mexico (MXN cards; OXXO cash vouchers and bank transfers as options), and it has usage-based billing, hosted Checkout, a hosted customer portal and signed webhooks, which removes most of the payment code we would otherwise write. Mercado Pago is familiar to Mexican buyers but its subscriptions are fixed-amount, so overage would be manual. The billing code sits behind one provider interface, so Mercado Pago can be added later if buyers ask for it.
- **CFDI invoices are separate.** Mexican businesses usually need a CFDI (factura). Stripe does not issue CFDIs; that needs a Mexican entity and an authorised provider (PAC). Who charges and who invoices is part of gate G2; the plan leaves a hook (`invoice issued` event) and does not build CFDI.
- **A free trial with included minutes, and no automatic charge at the end.** Lower friction for small businesses that are unsure; the trial's minutes are capped so it cannot run up costs, and the owner must confirm a plan before anything is charged.
- **Language is configuration.** Text comes from translation catalogues, and which one a person sees is decided by settings: their own choice, their business's language, then defaults the platform sets per country. Adding a language means adding a catalogue, not changing screens.
- **Assisted onboarding first.** The same wizard works when staff fill it in with the client on a call, and when the owner does it alone. Self-serve sign-up comes last and stays behind a feature switch.
- **Call forwarding first, new numbers second.** Mexican numbers need a regulatory bundle and none were available in the area code (`docs/costs.md`); forwarding the business's existing number to a platform number is the default. Buying numbers through Twilio's API is built but off until gate G5.

## Onboarding

Onboarding is a checklist the business can see and staff can track. Every step saves as it goes, so it can stop and resume.

![Flowchart: staff add the business and invite the owner, or the owner signs up; both reach the onboarding wizard (profile, hours and services, common questions, greeting and privacy notice, plan and trial, phone number, test call); the go-live checklist either passes to live or shows what is missing.](diagrams/onboarding-flow.svg)

*Planned. Source: [onboarding-flow.mmd](diagrams/onboarding-flow.mmd).*

The go-live checklist below lists what must be true before real callers reach the agent.

| Check | Why |
|---|---|
| Knowledge published, with hours and at least one service | The agent has something true to say |
| Greeting includes the privacy notice | Callers are told the call is transcribed (gate H2) |
| A phone number is active and forwarding was tested | Calls arrive at the agent |
| A test call reached the agent and appears in Calls | The whole path works end to end |
| A plan is chosen (trial or paid) | Usage is covered |
| At least one person besides the owner, or the owner confirmed working alone | Follow-ups have someone to do them |

## Owner gates

The loop stops at a gate until the owner records a decision in the tracker. Each has a default the loop may use if the owner writes "use default".

| ID | Gate | Blocks | Default |
|---|---|---|---|
| G1 | Commercial terms: plan names, MXN monthly prices, included minutes, overage per minute, setup fee, trial length and minutes | Real prices on screen | Placeholder plans "Básico" and "Profesional" with test prices, labelled not for sale; 14-day trial with 60 minutes |
| G2 | Legal and tax: which entity charges, CFDI invoicing, terms of service, the partners' agreement | Live mode (real money) | Build and test in Stripe test mode only |
| G3 | Stripe account and test keys in `.env` (the owner creates the account) | B4 onward against Stripe itself | Build against a local fake Stripe server, like the fake OpenAI server |
| G4 | Email provider and sending domain (for example Resend, Postmark or Amazon SES) | Real emails | Emails go to a development outbox shown in the console |
| G5 | Buying phone numbers through the Twilio API (costs money per number) | Automatic numbers | Staff assign numbers by hand; forwarding instructions for the business |
| G6 | Languages at launch, and the default language per country | B9 | Two catalogues, `es-MX` and `en-US`; Mexico defaults to `es-MX`, everywhere else to `en-US`; the console stays in English |
| G7 | A business's extra minutes: the default monthly limit, and what calls do when a business reaches it (keep answering at the platform's cost, take a short message only, or stop answering so calls go to the business's own line) | B5, B6 | Default limit 100 extra minutes; at the limit the agent keeps answering and nothing more is charged that month, and platform owners are alerted |
| G8 | Platform budget: daily and monthly cost limits, and whether reaching them stops new calls | B0 | MXN-equivalent of USD 5 a day and USD 50 a month (the pilot budget); alerts only, calls keep working |

## Iterations

Each iteration is one pull request, run by the loop below. The order follows the dependencies shown here.

![Flowchart of iteration order: B0 cost guard first, then B1 plans, then usage (B2) and the billing layer (B3, B4); the business billing page (B5) leads to overage (B6) and lifecycle (B7, which also needs email, B8); the translation layer (B9) and email lead to onboarding (B10–B12); self-serve sign-up (B13) needs lifecycle and phone setup; B14 tests everything.](diagrams/billing-iteration-order.svg)

*Planned. Source: [billing-iteration-order.mmd](diagrams/billing-iteration-order.mmd).*

### B0: Cost guard

Protects the platform's own spend before any billing exists, using the cost lines the agent already records. Platform daily and monthly budget with alerts (and an optional stop on new calls, G8); a per-business monthly cost check; a maximum call length enforced by the agent; a limit on repeated short calls from one number; a provider-limits checklist on the console's Configuration page (OpenAI budget, Twilio balance and auto-recharge, Stripe settings) that platform owners tick when confirmed. Alerts show in the console and, once B8 exists, by email.

**Done when:** a replayed call past the maximum length is ended by the agent; a planted day over budget raises the alert once; a burst of short calls from one number is refused after the limit.

### B1: Plans and entitlements

Tables `plans` (key, name, MXN monthly price with tax included, included minutes, overage per minute, default extra-minutes limit, number and seat limits, trial days and minutes, active, public; a price change creates a new price that existing businesses get only after notice) and `plan_features`; `subscriptions` (business, plan, status, trial end, current period, provider ids). Feature decision order gains the plan step. Console **Plans** page (`billing:manage`, a new platform permission for Platform owner and Billing). Seed the G1 placeholder plans. Every existing business gets a "Piloto" plan that matches today (all current features, no charge).

**Done when:** a plan change on a business changes its features as the decision order says; prices are data.

### B2: Usage metering and limits

Billable minutes per call; a daily usage roll-up per business; a business **Usage** page (minutes used of included, by day; no money); in-app notices at 80% and 100% of included minutes and at 80% of the extra-minutes limit; console usage against plan.

**Done when:** usage matches the calls table for a test month, and the 80% notice shows once.

### B3: Billing layer and fake Stripe

A `billing` module with one provider interface; a local fake Stripe server (customers, prices, Checkout, portal, subscriptions, meter events, signed webhooks) for development and tests; webhook endpoint with signature check and an idempotent `billing_events` log; subscription state kept from events only.

**Done when:** a fake subscription created, renewed and failed moves the business through the states in the diagram, and replaying a webhook changes nothing.

### B4: Stripe test mode

The same calls against Stripe's test mode when G3 keys are set: products and prices synced from plans, Checkout sessions, Customer Portal sessions, meters. A console check that the keys work and the webhook is reachable.

**Done when:** a test card subscribes a business through Checkout and the webhook marks it active (G3); without keys, the fake server is used.

### B5: Business billing page

**Settings → Billing** (`billing:read`, Owner): current plan, status, trial days left, minutes used of included, the **next bill so far** (plan plus extra minutes), the **extra-minutes limit** (the owner can lower it, down to zero), invoices, change plan (exact amount with tax shown, then "Confirm and pay"), manage payment method (Customer Portal), cancel at period end with no fee.

**Done when:** an owner can start, change and cancel a plan in test mode, never without seeing the amount first; Admin and below cannot see the page.

### B6: Overage and invoices

A worker job reports each business's minutes to the provider before the period closes, never more than the extra-minutes limit; the G7 behaviour at the limit; a hold for staff review on days with unusual usage; invoices show included and overage lines; a console reconciliation view (our minutes against billed minutes, per business and month); staff credits, refunds, discounts and complimentary plans (`billing:manage`, audited, with a reason); a margin view of revenue against cost per business and month.

**Done when:** a test month with overage produces an invoice whose overage line equals our count, a month past the limit bills exactly the limit, and a held day is not billed until staff release it.

### B7: Subscription lifecycle

Trial ending without an automatic charge (calls pause until the owner confirms a plan), price-change notices 30 days ahead, past due with a grace period (default 7 days), automatic suspension with reason "billing", reactivation on payment, cancellation at period end, and data kept after cancellation per the retention rules. Console **Billing** dashboard: monthly recurring revenue, trials ending this week, past due, suspended for billing.

**Done when:** each arrow in the lifecycle diagram is exercised with the fake provider and leaves the right banner, emails and audit entries.

### B8: Transactional email

A mail provider interface with a development outbox (console **Developer → Outbox**); templates from the same translation catalogues (B9), in the recipient's language: team invite, sign-in link, welcome, trial ending (7 days and 1 day before), usage at 80% and 100%, extra-minutes limit reached, price change notice, payment failed, suspended, reactivated, receipt link; and platform cost alerts to platform owners. Real sending once G4 is set. Unsubscribe is not needed for these service emails, but every email says why it was sent.

**Done when:** each lifecycle event sends its email to the outbox in the recipient's language.

### B9: Translation layer

Every business-facing text comes from a translation catalogue, and the language is a setting at three levels, so each business can change it and the platform can set it by location.

- **Catalogues.** One catalogue per locale (`es-MX` and `en-US` first), built from the existing per-screen messages files. Keys are checked at build time, so a missing translation fails the check instead of showing English by accident. Dates, numbers, times and money are formatted for the locale.
- **Who decides the language,** in this order: the person's own choice (account menu), then their **business's language** (Settings → Business, `settings:edit`), then the **platform default for the business's country** (console, `tenants:create`; for example Mexico → `es-MX`), then the browser's language for signed-out pages such as sign-in and sign-up, then `en-US`.
- **Location.** Each business gets a country (asked in onboarding and in Settings → Business, suggested from its phone number and time zone). Changing the platform default for a country changes every business there that has not chosen its own language.
- **Where it applies.** All business screens, sign-in and sign-up, the onboarding wizard, and emails (in the recipient's language, B8). The admin console stays in English for now; the agent's spoken language stays part of Knowledge, separate from the portal's language (built in B15: Knowledge → Language and style).
- **Adding a language later** is one new catalogue file plus listing it in the console; no screen changes.

![Flowchart of the language decision: the person's own choice, else the business's language, else the platform default for the business's country, else the browser language on signed-out pages, else en-US.](diagrams/language-resolution.svg)

*Implemented in B9 and checked 2026-12-04. Source: [language-resolution.mmd](diagrams/language-resolution.mmd).*

**Done when:** a business switched to English shows English to its team unless a person chose otherwise; a new business in Mexico starts in Spanish with no setting made; a person's own choice wins over both; and a key-completeness check passes for every catalogue.

### B10: Onboarding foundation

An `onboarding` record per business (steps, who did each, when), staff-assisted creation (console **Add a business** becomes the first onboarding step: plan, owner invite email), and a **Getting started** checklist on the business's Calls page until it goes live. Console **Onboarding** page: every business by stage, and ones stuck more than three days.

**Done when:** a business created by staff shows its checklist to the owner, and the console shows its stage.

### B11: Onboarding wizard

The owner's (or staff's) wizard: business profile, hours and services, common questions, greeting and privacy notice, plan and trial. It writes a Knowledge draft as it goes and publishes it at the end. Resumable; each step explains what the agent will say, with a preview.

**Done when:** a new business can go from empty to a published Knowledge version without opening the Knowledge page.

### B12: Phone setup and go-live

Staff assign a platform number (automatic purchase behind G5); the business gets forwarding instructions for its carrier and its number; the portal recognises the first test call to the new number and ticks the step; the go-live checklist above; the business moves to **Live**.

**Done when:** a replayed test call to the assigned number ticks "test call" and the business can go live; a business missing a check cannot.

### B13: Self-serve sign-up

Public sign-up behind a feature switch (or an invite code from the partner): email verification, business creation, then the wizard and trial. Rate limits and one trial per email domain and per phone number.

**Done when:** a new owner can sign up, finish the wizard and start a trial without staff, and a second trial from the same email is refused.

### B14: Test batch

As in earlier loops, new automated tests wait until the end: cost guard (budget alerts, maximum call length, repeated callers), the no-surprise rules (no charge without confirmation, nothing billed past the limit, held days, trial end without charge), plan and entitlement tests, usage rounding, webhook signature and idempotency, every lifecycle transition with the fake provider, email per event and language, catalogue completeness and the language resolution order, onboarding resume, go-live blocking, sign-up abuse limits, and browser tests for the billing page, the wizard and the console billing pages.

**Done when:** `npm run verify` passes with the new tests.

## Deferred

Not in this loop: CFDI invoices (needs gate G2 and a PAC), Mercado Pago, annual plans, reseller or partner commission tracking, sales tax handling beyond what Stripe Tax offers, and in-product upgrade prompts.

## Loop protocol (for the agent)

Same as the [platform UI loop](platform-ui-plan.md#loop-protocol-for-the-agent), with two additions:

1. Run from the agent worktree `~/Projects/.worktrees/Voice-agent-platform`. Pick the first `todo` row whose dependencies are `done` and whose gate is cleared (`cleared` or `use default`); if a gate blocks it, report the gate and stop.
2. Never use live Stripe keys, never send a real email, and never buy a phone number while the matching gate is open. Never make any change that could charge a business or spend platform money without it passing through the no-surprise rules above. Before running tests, wait until no other session is using the shared test database.

Start it with:

```text
/loop Work the billing and onboarding loop: follow "Loop protocol (for the agent)" in docs/portal/billing-onboarding-plan.md on origin/main of the voice agent repo (agent worktree ~/Projects/.worktrees/Voice-agent-platform). One iteration per run, merge, continue.
```

## Tracker

Gates: `open`, `use default`, `cleared` (with the decision). Statuses: `todo`, `in_progress`, `done`, `blocked`.

| Gate | Status | Decision |
|---|---|---|
| G1 | use default | 2026-12-04: owner said "Use defaults, start" |
| G2 | use default | 2026-12-04: owner said "Use defaults, start" |
| G3 | use default | 2026-12-04: owner said "Use defaults, start" |
| G4 | use default | 2026-12-04: owner said "Use defaults, start" |
| G5 | use default | 2026-12-04: owner said "Use defaults, start" |
| G6 | use default | 2026-12-04: owner said "Use defaults, start" |
| G7 | use default | 2026-12-04: owner said "Use defaults, start" |
| G8 | use default | 2026-12-04: owner said "Use defaults, start" |

| ID | Iteration | Depends on | Gate | Status | PR | Updated | Notes |
|---|---|---|---|---|---|---|---|
| B0 | Cost guard | — | G8 | done | [PR 43](https://github.com/Yeshua933/Voice-agent-platform/pull/43) | 2026-12-04 | Migration 0015 (`platform_settings`, `cost_alerts`, `guard_events`); `@vap/db` cost-guard module; agent refuses repeat callers (in-memory keyed hash, no number stored) and over-budget calls when the stop is on, and ends calls at the maximum length (goodbye then `calls.hangup`); worker checks budgets every 5 min, each alert once; console Cost guard page (usage:read; new `budget:manage` for Platform owner and Billing) and alerts in the bell. Days and months are UTC |
| B1 | Plans and entitlements | B0 | G1 | done | [PR 44](https://github.com/Yeshua933/Voice-agent-platform/pull/44) | 2026-12-04 | Migration 0016: `plans` (MXN numeric(12,2), tax included), `plan_features`, `subscriptions` (one per business, RLS, a copy of its price). Seeded Piloto (private, no charge; every existing business, `comped`) and placeholder Básico MXN 799 / 150 min and Profesional MXN 1,499 / 400 min (G1 default, "not for sale"). Feature order: kill switch → business setting → plan → default. Console Plans page and "change plan (no charge)" per business; new `billing:manage` (Platform owner, Billing). Paid plans start only at checkout (B5) |
| B2 | Usage metering and limits | B1 | — | done | [PR 45](https://github.com/Yeshua933/Voice-agent-platform/pull/45) | 2026-12-04 | `@vap/db` usage: billable minutes = ended calls only, rounded up per started minute; period = subscription's or the calendar month in the business's time zone. Migration 0017 `usage_notices` (RLS), raised once per period by the worker (80%, 100% of included; 80% of extra limit). Business Usage page under Insights (minutes only), notices in the bell, console plan card shows minutes used. Deviation: no daily roll-up table; usage is computed from calls, the source of truth |
| B3 | Billing layer and fake Stripe | B1 | — | done | [PR 46](https://github.com/Yeshua933/Voice-agent-platform/pull/46) | 2026-12-04 | `@vap/billing`: Stripe SDK 23.1.0 pointed at `@vap/fake-stripe` (`npm run billing:fake`, port 3400) unless `BILLING_PROVIDER=stripe`; live keys refused until G2. `startCheckout` (placeholder plans refused, price from the plan, trial on first subscription), `portalSession`, `handleWebhook` at `/api/billing/webhook`: signature check, migration 0018 `billing_events` log (applied once, row lock), stale events ignored via `provider_event_at`. Trial = trial minutes and no extra minutes; active = plan minutes and default extra limit; suspension kept unless canceled. Smoke on vap_test: checkout → trial → active → renew → past_due → active → canceled, replay and stale event change nothing, bad signature 400 |
| B4 | Stripe test mode | B3 | G3 | done | [PR 47](https://github.com/Yeshua933/Voice-agent-platform/pull/47) | 2026-12-04 | Migration 0019 `plan_provider_prices` (product and monthly price per plan and provider: fake, stripe_test, stripe_live). `syncPlans` copies plans that can be sold (active, not placeholder, not free); a changed price makes a new provider price and archives the old one. One meter `vap_extra_minutes` for B6 (`platform_settings` `billing_meter:<provider>`). Checkout now uses the synced price. Console → Plans: Billing provider card with "Check keys and webhook" (key, registered endpoint, URL answers) and "Sync plans" (audited, `billing:manage`). Smoke on vap_test with the fake: sync created/unchanged/new price, placeholders skipped, meter created once, console check all green, checkout charged the synced MXN 349 price and the webhook set trial. G3 default: real Stripe test mode not exercised (no keys); setup steps in `.env.example` |
| B5 | Business billing page | B2, B4 | — | done | [PR 48](https://github.com/Yeshua933/Voice-agent-platform/pull/48) | 2026-12-04 | Settings → Billing (`billing:read`, Owner; new `billing:change`, Owner only): plan and status, trial end or renewal date, minutes used, **next bill so far** (plan or scheduled plan + extra minutes up to the limit), extra-minutes limit (0 to the plan default; trials never charge extras), plan cards, invoices from the provider, Manage payment method (Customer Portal), cancel at end of month and undo. Every change is quoted first (`quotePlanChange`: today and monthly amounts, tax included) and confirmed against the same quote; a different amount or a quote older than 10 minutes is refused with nothing charged. Upgrades prorate now (provider invoice preview); trial switches charge nothing; downgrades are carried in metadata and applied by the webhook only when the paid month renews (migration 0020 `scheduled_plan_key`, `scheduled_at`). Smoke on vap_test (fake Stripe): checkout trial → switch in trial → active → upgrade charged exactly the quoted MXN 400.00 → mismatched confirm refused, no invoice → downgrade scheduled, kept, rescheduled, applied at renewal at MXN 299 → limit 10 shows MXN 40.00 worst case → cancel and keep; Admin gets 404 |
| B6 | Overage and invoices | B5 | — | done | [PR 49](https://github.com/Yeshua933/Voice-agent-platform/pull/49) | 2026-12-04 | Migration 0021: `usage_reports` (idempotent meter reports), `usage_holds` (held / released / waived), `billing_adjustments`, and a metered extra-minutes price per plan on `plan_provider_prices`. Checkout adds the metered line; worker every 5 min holds unusual days (≥ 60 min and ≥ 5× the usual day; owner notice and platform alert) and reports the difference between chargeable and reported minutes, never past the owner's limit; G7 default: at the limit calls continue, nothing more is charged, platform owners alerted once per period. Downgrades keep this month's extra-minute rate. Console business **Billing** tab: our minutes vs reported vs billed, release or waive held days, credit / refund / one-time discount (`billing:manage`, reason, audited). Console **Margin** page: paid revenue minus refunds against cost at an assumed USD→MXN rate (`USD_MXN_RATE`, default 17.50, an estimate). Owner Billing page shows credits and held days. Smoke on vap_test with the fake: 5 extra reported once; held 70-minute day not reported until released; past the limit reports exactly 20; renewal invoice: plan MXN 299 + extra minutes × 20 = MXN 80; credit MXN 100, refund MXN 50, 50% discount once all reach the next bill |
| B7 | Subscription lifecycle | B5, B8 | — | done | [PR 51](https://github.com/Yeshua933/Voice-agent-platform/pull/51) | 2026-12-04 | Migration 0023 (`past_due_since`, `pending_price_mxn`, `price_change_at`). Free trials take no card and end canceled (Stripe `missing_payment_method: cancel`); confirming a plan during the trial adds the card and keeps the trial's end date, replacing the card-free subscription. Trial reminders 7 and 1 days before. Past due starts a 7-day grace period, then suspension with a `billing:` reason (calls refused via `tenant_for_number`, portal readable), cancellation 30 days later; paying reactivates at once. Staff suspensions are never lifted by billing. Owner cancel ends at renewal. Price changes: saving a plan announces the new price to businesses paying another, applied 30 days later (subscription and Stripe item). Banners for trial end, grace end, price change and billing pauses; console **Billing** dashboard (MRR, trials ending, past due, paused for billing, price changes). Emails and `system:billing` audit entries for each step. Smoke on vap_test (fake Stripe): every arrow of the lifecycle diagram, with status, `tenant_for_number`, banner, emails and audit checked |
| B8 | Transactional email | — | G4 | done | [PR 50](https://github.com/Yeshua933/Voice-agent-platform/pull/50) | 2026-12-04 | New `@vap/mail`: templates in es-MX and en-US, each saying why it was sent (invite, sign-in link, welcome, trial ending, usage 80% / 100%, extra-minutes 80% and limit reached, usage held, price change, payment failed, suspended, reactivated, receipt; platform cost alerts in English). Migration 0022 `email_outbox` with a dedupe key per event and recipient; G4 default: the outbox is the only provider (`MAIL_PROVIDER=outbox`), nothing is sent, rows purged after 30 days. Language: the business's time zone until B9 adds a setting (Mexico → es-MX, else en-US; staff en-US). Sent from: team invite, sign-in link (link never kept in production, hidden in the console), welcome on create, worker job for usage notices and cost alerts, billing webhook for receipts and failed payments. Console **Developer → Outbox** (`config:read`). Trial ending, price change, suspended and reactivated templates are ready for B7, which raises those events. Smoke on vap_test: invite and sign-in in es-MX, welcome in en-US for a New York business, usage 80% and limit emails once (second run 0), cost alerts to platform owners, receipt MXN 299.00 and payment failed from the fake Stripe, a replayed webhook sends nothing new; owners get 404 on the Outbox |
| B9 | Translation layer | — | G6 | done | [PR 52](https://github.com/Yeshua933/Voice-agent-platform/pull/52) | 2026-12-04 | `lib/i18n` catalogues: each business messages file (calls, inbox, follow-ups, knowledge, usage, billing, settings, sign-in, shell) has English and a Spanish copy typed as the same shape, so a missing key fails `npm run check`. The language is resolved per request (person → business → country default → browser → en-US), kept per request on the server (never a shared variable) and carried to the browser by `<html lang>`; dates and numbers follow it. Migration 0024: `tenants.country`, `tenants.locale`, `user_settings`; Mexican time zones set to MX. Account menu: each person's language; Settings → Business: country (suggested from phone and time zone) and language; console **Languages** page for country defaults (G6 default MX → es-MX). Emails use the same rules per recipient. Console stays English. Test businesses are pinned to English in e2e setup. Smoke on vap_test: Fumifaster renders es-MX with no hydration errors, person, business and country choices each switch it, the console stays English, sign-in follows the browser, emails follow the recipient |
| B10 | Onboarding foundation | B8, B9 | — | done | [PR 53](https://github.com/Yeshua933/Voice-agent-platform/pull/53) | 2026-12-04 | Migration 0025 `onboarding` (stage, steps with when and by whom, working alone; existing businesses marked live). Eight steps read from the business's own data, so none can show done falsely: added, owner signed in, Knowledge published with real hours and a service, privacy notice in the greeting, plan (trial, active or pilot), active number, a finished test call, a teammate or "I work alone". Console **Add a business** now picks the plan (pilot comped, or the owner starts a trial later; nothing charged) and starts onboarding; the owner gets the welcome email. **Getting started** checklist (es/en) on the Calls page until live, with links to where each step is done. Console **Onboarding** page: stage, progress, next step, stuck after 3 days without a change. Smoke on vap_test: staff create a pilot business, console shows Setting up 3/8; the owner signs in with the outbox link and sees Primeros pasos 4/8; working alone, a test call and published Knowledge tick it to 8/8 with who and when; 4 days idle shows Stuck; live businesses show no checklist |
| B11 | Onboarding wizard | B10 | — | done | [PR 54](https://github.com/Yeshua933/Voice-agent-platform/pull/54) | 2026-12-04 | `/setup` wizard (es/en, `context:edit`): your business, hours and services, common questions, greeting and privacy (live preview of what callers hear, `greetingText` shared with the agent), plan (links to Billing; pilot or trial counts as ready), review and publish. Each step saves the same Knowledge draft the Knowledge page edits and records the step (migration 0026 `onboarding.wizard_step`), so it resumes where it stopped; console placeholders show as empty fields. Website and address are now optional; the agent's instructions leave out empty fields. Getting started links Knowledge and privacy steps to the wizard. Smoke on vap_test: a staff-created business's owner signs in, fills the six steps (resuming mid-way), publishes, and the checklist ticks Knowledge and privacy, without visiting /context |
| B12 | Phone setup and go-live | B11 | G5 | done | [PR 55](https://github.com/Yeshua933/Voice-agent-platform/pull/55) | 2026-12-04 | G5 default: no automatic purchase; staff assign a number on the console business page (refused if another business has it) and turn numbers on or off, audited. Settings → Phone numbers (es/en): the agent's number, publish it or forward a mobile line (**61*, **67*, **21*, cancel ##002#; landlines via the carrier; labelled as typical codes). The test-call step now needs a finished call to an active number of the business. Go-live checklist (Knowledge, privacy notice, plan, number, test call, team): **Go live** on Getting started (`settings:edit`) and on the console Onboarding page (`tenants:create`), refused on the server with the missing checks; `went_live` audited; the checklist then disappears. Smoke on vap_test: staff assign a second number and switch off the first; the owner sees forwarding codes for it; a call to the old number does not count; a console replay (fake OpenAI, real agent process) to the assigned number ticks the test call; the owner goes live; a business missing four checks is refused |
| B13 | Self-serve sign-up | B7, B12 | — | done | [PR 56](https://github.com/Yeshua933/Voice-agent-platform/pull/56) | 2026-12-04 | `/sign-up` (es/en, browser language): business name, email, business phone, country; closed by default (platform setting `signup`), open with an invite code (`/sign-up?code=…`) or when staff open it (console Onboarding page). Migration 0027 `signup_requests` (token and IP only as hashes). Only a request is kept until the emailed link (outbox, 24 h, single use, claimed atomically) is opened; then the business, owner and Knowledge draft are created on the first public plan with a trial (never the free pilot), the owner is signed in without a second email and lands in the wizard. Limits: 5 requests per IP per hour, 3 per email per day, one account per email, one trial per company email domain (per address for webmail) and per phone. Also fixed: a plan not yet started can be chosen on Billing; dates and country names are formatted from portal tables, because the server's Node may lack Spanish locale data (hydration mismatch). Smoke on vap_test: a wrong code is refused, staff add a code, the owner signs up, opens the link once (a second use is refused), finishes the wizard, starts a card-free trial on the fake Stripe and publishes; same email, same company domain and same phone are refused; the sixth request in an hour is refused; no hydration errors |
| B14 | Test batch | B6, B13 | — | done | [PR 57](https://github.com/Yeshua933/Voice-agent-platform/pull/57) | 2026-12-04 | New automated tests, run by `npm run verify`. Agent (`guard.test.ts`): longest call says goodbye and hangs up; a repeated caller is refused with no call stored and no number kept; the repeat-caller window. Database (`billing-rules.test.ts`): minute rounding, only ended calls, extras capped at the limit, held/released/waived days, notices once, budget alerts once, plan → feature order with business setting and kill switch, the language order and country defaults, onboarding steps from data and go-live blocking. Billing package (`billing.test.ts`, fake Stripe in process): bad signature, replayed and older events, every lifecycle arrow (trial end without charge, reactivation, grace, billing suspension, staff suspension kept, cancel after 30 days), refused mismatched or expired quotes and exact upgrade charge, downgrade at renewal, extra minutes reported once up to the limit, price notice then change, the emails each sends. Mail templates in both languages. Portal: every Spanish catalogue complete at runtime, dates without locale data. Browser: `billing.spec.ts`, `onboarding.spec.ts`, `languages.spec.ts` (each with its own businesses). Found and fixed: the fake Stripe matched subscription items by position instead of by price type. Catalogue completeness is also enforced by `npm run check` |
| B15 | Agent language and style | B9, B11 | — | done | [PR 58](https://github.com/Yeshua933/Voice-agent-platform/pull/58) | 2026-12-07 | Added after the plan, at the owner's request. Knowledge → **Language and style** and wizard step 4 (now "Agent and greeting"): the language callers hear (es-MX default, en-US) and one of four styles (Professional = the original agent, Warm, Brief, Service-focused), each card showing a sample greeting and answer in the chosen language from `@vap/context`. Stored in the Knowledge profile (`language`, `style`; no migration); a business that never chose keeps byte-identical Spanish instructions and greeting. The agent sets caller transcription to the business's language and sends the greeting and max-length goodbye in it. Scoring rule checks also catch English prices, bookings and "I don't have that". Smoke on vap_test: owner switches Fumifaster to English + Warm, preview and samples update, draft saves and reloads; 375 px layout. No real English call yet; voice choice and audio samples not built |
