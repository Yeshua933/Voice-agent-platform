---
aliases:
  - go-live plan
  - first client onboarding
  - onboarding checklist
  - Mexican phone number
  - call forwarding setup
reviewed: 2026-12-17
---

# Fumifaster go-live status and onboarding checklist

**One-line:** Where the Mexico offering stands on the road to its first live client, and the checklist that takes Fumifaster from today's US test number to real callers on its own 998 number.

**Up:** [Fumifaster pilot](README.md) · [Phases](../../../ROADMAP.md) · [Active work](../../../ACTIVE.md).

**Production check on 2026-12-16** — The database migration marked Fumifaster live. At review time the business had a published profile, one active number and a comped Piloto subscription, but no team members, no greeting disclosure and no completed production calls. The verified platform founder has a separate role from a business owner. Keep customer forwarding off until the checklist passes.

The [deployment note](../../../technical/infrastructure/deploy-plan.md) records hosting and founder access. [PR #67](https://github.com/Yeshua933/Voice-agent-platform/pull/67) keeps business and owner creation together. Staff can onboard pilots while self-service trials are unavailable. [PR #68](https://github.com/Yeshua933/Voice-agent-platform/pull/68) restricts calls during setup. [PR #69](https://github.com/Yeshua933/Voice-agent-platform/pull/69) adds the recovery actions below. The Chrome tests used simulated calls and checkout.

**Review on 2026-12-17** — Published hours still included “pendiente de confirmar”. No solo confirmation was recorded. One active number does not establish Mexican routing. [PR #70](https://github.com/Yeshua933/Voice-agent-platform/pull/70) protects setup edits across business switches. See [feature coverage and test results](../../../technical/production-readiness.md).

**Production recovery on 2026-12-17** — With approval for both changes, the operator confirmed the imported Live record had zero calls and an empty team. One database transaction moved the existing business to Setup and assigned the verified platform founder as its first business owner. After commit, the database showed Setup, no live date, one member matching the verified founder with the owner role, zero calls and one audit entry for each action. No carrier settings changed. A fresh owner session and a controlled call are still pending.

## Where the plan stands

The table maps each phase of the [roadmap](../../../ROADMAP.md) to what exists today.

| Phase | Status | Evidence or gap |
|---|---|---|
| 0 Discovery | **Pending** | Public-website context drafted; the owner has not confirmed services, hours, service area or quote rules |
| 1 Connectivity | **Verified 2026-12-03** | First Spanish call on the US test number +1 689 588 1826 passed end to end (Twilio, OpenAI, agent, database, portal, scoring) |
| 2 Business knowledge | **Implemented, not verified** | Knowledge editor, caller-question topics, answer templates and after-call scoring are built. Only one real call so far; the exit test needs 20 synthetic calls ([testing](testing.md)) |
| 3 Business actions | **Not started** | No lead-capture tool yet. Calls that need a callback can be sent to the Follow-ups board by hand or by scoring |
| 4 Live pilot | **Blocked** | Go-live checklist, forwarding codes and the Go live button are built (iteration B12). The migration label alone does not prove readiness. See the next section |
| Billing and onboarding (B0–B15) | **Implemented in test mode** | Plans, usage, fake Stripe, Spanish screens, wizard, sign-up. Real money is off until legal and tax (gate G2) and prices (gate G1) are decided |

The 2026-12-15 review used application commit `71070a5`, `docs/costs.md` and `docs/portal/billing-onboarding-plan.md`. The production check above supersedes its hosting status.

## What blocks real callers

Confirm each item before routing customer calls.

1. **Production routing.** Confirm the OpenAI webhook points to the Lightsail service, verify backups and complete a controlled end-to-end call. Lead: technical co-founder.
2. **A Mexican number.** Twilio had no 998 or 984 numbers on 2026-12-02. Buying one costs money and needs a regulatory bundle, so it awaits joint co-founder sign-off. See [Get the Mexican number](#get-the-mexican-number).
3. **Confirmed business facts.** Fumifaster's owner confirms services, hours, service area and how quotes work. Lead: commercial co-founder.
4. **Privacy notice (gate H2).** Publish an *aviso de privacidad* and turn on "Privacy notice in the greeting", so callers hear the call is transcribed. Lead: both co-founders.
5. **Test calls.** Run the 20 [test scenarios](testing.md) on the deployed server and record the results.
6. **Spend limits.** Set the OpenAI project budget and check Twilio's balance and auto-recharge (console Cost guard checklist). Rotate the OpenAI key before 2027-01-01.

Charging money is a separate gate: the partners' agreement, which entity charges and CFDI invoicing (gate G2). Fumifaster can go live on the free **Piloto** plan before that.

## Get the Mexican number

**Routing decision on 2026-12-17** — Customers keep calling the existing Mexican business line. After approval, forward unanswered calls to a new Mexican AI destination dedicated to Fumifaster. The same service can answer for many businesses. Each business needs its own destination because the agent selects the published profile by called number. [Twilio's forwarding field](https://www.twilio.com/docs/voice/twiml) depends on carrier support.

The [Co-founder / Partner](../../../technical/production-readiness.md#business-partner-access) selects the existing Fumifaster record in All businesses and enters the public contact line in setup. The technical admin (`platform_owner`) separately assigns the new AI destination after purchase and provisioning. Entering a contact number cannot port, buy or forward a line. No purchase or forwarding change is recorded here.

```mermaid
flowchart LR
    C[Caller dials Fumifaster's 998 number] --> F{Fumifaster's line forwards}
    F -->|Unanswered or busy| T[Platform's Twilio Mexico number]
    F -->|Owner answers| O[Fumifaster staff]
    T --> A[OpenAI Realtime agent]
    A --> P[Portal: Calls and Follow-ups]
```

*Planned flow. Alt text: a caller dials Fumifaster's 998 number; if nobody answers or the line is busy, it forwards to the platform's Twilio Mexico number, which connects to the AI agent, and the call appears in the portal.*

Choose the number type with this table (Twilio list prices, checked 2026-12-15).

| Option | Monthly | Receiving calls | Notes |
|---|---:|---:|---|
| Mexico local number, any available area code | $6.25 | $0.0100/min (Programmable Voice), $0.0060/min (Elastic SIP trunk) | **Recommended.** Callers never see it; only the forwarding target |
| Mexico mobile number (for example 55) | $15.00 | Same | Seen in stock on 2026-12-02; costs $8.75 more each month |
| Mexico toll-free | $30.00 | $0.2161/min | Not needed for forwarding |
| Keep the US test number | $1.15 | — | Forwarding from Mexico to a US number is an international call; do not use for clients |

Steps:

1. Both co-founders confirm the spend.
2. In the Twilio console, check which Mexican local numbers are in stock and what the regulatory bundle asks for (an address and an identity document). Record the requirements here; do not store the documents in the vault.
3. Buy the number and point it at OpenAI. Today's route is a TwiML Bin with `?X-Called-Number={{To}}`. An Elastic SIP trunk costs less per minute ($0.0060 against $0.0140 for both TwiML legs) and is worth switching to before scale; set `PHONE_RATE_SKU` to match.
4. Log the purchase in the code repository's `docs/costs.md`.
5. In the portal console, assign the number to Fumifaster (business page → Phone numbers).
6. After testing and approval, Fumifaster forwards its line. Typical Mexican mobile codes: `**61*<number>#` when unanswered, `**67*<number>#` when busy, `**21*<number>#` for all calls, `##002#` to cancel. A landline is set with the carrier (Telmex or other). Confirm the codes and any forwarding charge with Fumifaster's carrier.

Expected result: a call to Fumifaster's 998 number that nobody answers appears in the portal's Calls page within seconds, and the onboarding checklist ticks "test call".

## First-client onboarding checklist

The portal's Getting started checklist (iteration B10) ticks most of these from data; the rest are done outside the portal. Work top to bottom.

**Before onboarding (platform)**

- [x] Lightsail services deployed and public health and sign-in checks passed.
- [ ] Verify a recent backup, restore it in isolation and test restart and recovery. Complete the [technical checks](testing.md#technical-checks).
- [ ] OpenAI project budget set; Twilio balance and auto-recharge checked; platform budget alerts on (gate G8: USD 5 a day, USD 50 a month).
- [ ] Mexican number bought, routed to OpenAI and logged in `docs/costs.md`.
- [x] Resend delivered a founder sign-in email. Verify the intended business recipient before sending customer notices.

**With the client (commercial co-founder leads, technical co-founder supports)**

- [ ] Explain the pilot: free Piloto plan, what the agent will and will not do (no prices it was not given, no appointments), and how to switch forwarding off.
- [ ] Get written agreement to the pilot and to call transcription.
- [x] Move the existing imported business to Setup. Confirmed on 2026-12-17 in [Onboarding](https://voice.whitetower.app/console/onboarding) data.
- [x] Assign the verified founder as the first business owner. Membership and audit entry confirmed on 2026-12-17. Review access under [Fumifaster](https://voice.whitetower.app/console/businesses/fumifaster) → **Users and roles**.
- [ ] Owner signs in and completes the setup wizard: business details, hours and services, common questions (add the pest-control answer templates), agent language and style, greeting with the privacy notice.
- [ ] Owner confirms every fact the agent says; replace anything taken from the website that is out of date.
- [ ] Add a teammate for callbacks, or mark "I work alone".
- [ ] Assign the Mexican number and confirm forwarding and rollback instructions with the carrier.

**Test, then go live**

- [ ] Under Calls → **Getting started**, enter the number you will call from with its country code. Choose **Allow test calls**, then call the assigned number with caller ID enabled within ten minutes. Only the designated caller ID passes during setup. A carrier can change caller ID when forwarding.
- [ ] Finish a call on the current published version and confirm it appears in Calls. If the profile changes during setup, publish and repeat the test. Coordinate a controlled forwarding test before customer cutover.
- [ ] Run the [test scenarios](testing.md); zero invented prices, bookings or safety assurances.
- [ ] Owner reviews three or more calls in the portal and agrees with the answers.
- [ ] Rehearse cancellation with the carrier and verify calls return to the original line. Confirm who can stop forwarding.
- [ ] After owner approval and external checks, press **Go live** from Setup. Confirm the audit entry before enabling agreed forwarding. The application cannot verify carrier rollback, consent or backups.

**First two weeks**

- [ ] Review calls and the Caller questions tab twice a week; turn unanswered questions into answers.
- [ ] Compare minutes and cost per call with the [cost model](../../../financials/README.md); update it with measured numbers.
- [ ] Ask the owner whether calls were recovered and whether they would pay, and at what price.

Related: [cost per client against the plans](../../../financials/README.md#cost-per-client-against-the-plans).
