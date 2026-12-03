---
aliases: [pricing, budget, Twilio cost, OpenAI cost, cost per call]
reviewed: 2026-12-02
---

# Voice agent costs

Part of the [local phone test setup](local-test-setup.md). This note tracks what the Fumifaster voice agent costs to run: phone numbers, Twilio call minutes, and OpenAI Realtime usage.

**Status (2026-12-02):** Twilio account **upgraded** with $20 prepaid; US number +1 689 588 1826 at $1.15/month; OpenAI project `voice-agent-platform`. No calls made yet, so no usage spend. Rates below are list prices from public pages, checked 2026-12-02; per-minute AI cost is an **estimate**.

## Running costs per item

This table lists each paid item, its list price and where the price comes from.

| Item | Price (USD) | Basis | Status |
|---|---|---|---|
| Twilio US local number (+1 689 588 1826) | $1.15 / month (toll-free $2.15) | [Twilio US voice pricing](https://www.twilio.com/voice/pricing/us) | Active since 2026-12-02 |
| Twilio inbound call minutes (US local) | $0.0034 / min for Elastic SIP; the TwiML Bin route in use may bill at Programmable Voice rates (receive plus the outgoing SIP leg), not confirmed | [Twilio SIP pricing, US](https://www.twilio.com/en-us/sip-trunking/pricing/us) | Listed |
| Twilio Mexico local number | $6.25 / month listed (mobile, e.g. 55, $15; toll-free $30); no 998 or 984 numbers were available on 2026-12-02 | [Twilio Mexico voice pricing](https://www.twilio.com/voice/pricing/mx); needs a regulatory bundle (address + ID) and an upgraded account | Listed |
| Twilio Mexico inbound minutes | $0.0100 / min (Programmable Voice rate; SIP trunk rate not confirmed) | [Twilio Mexico voice pricing](https://www.twilio.com/voice/pricing/mx) | Listed |
| Twilio emergency calling add-on | $0.75 / month per number | Twilio pricing pages | Optional |
| OpenAI `gpt-realtime-2.1-mini` audio | $10 / 1M input tokens, $20 / 1M output tokens (text $0.60 / $2.40); cached input: audio $0.30, text $0.06 per 1M (cached prices checked 2026-12-03) | [OpenAI model page](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini) | Listed |
| OpenAI caller transcription, `gpt-realtime-whisper` (agent default since 2026-12-03) | $0.017 / min of caller audio, billed by duration | [OpenAI model page](https://developers.openai.com/api/docs/models/gpt-realtime-whisper), checked 2026-12-03 | Listed |
| OpenAI caller transcription, `gpt-4o-mini-transcribe` (marked **Deprecated** by OpenAI) | $1.25 / 1M audio input tokens, $5 / 1M output tokens (≈ $0.003 / min) | [OpenAI model page](https://developers.openai.com/api/docs/models/gpt-4o-mini-transcribe), checked 2026-12-03 | Listed; not used by default |
| OpenAI audio, per minute of call | about $0.02–0.05 / min | **Estimate**: assumes ~600 input and ~1,200 output audio tokens per minute, plus the instructions re-read each turn | Estimate |
| Tailscale Funnel (public URL for testing) | $0 | Included in the personal plan | Free; on since 2026-12-02 |
| LastPass | $0 extra | Existing account | Free |

## Example: one 3-minute test call

This is a rough estimate, not a measured bill.

- Twilio minutes: 3 × $0.0034 ≈ $0.01
- OpenAI audio: 3 × $0.02–0.05 ≈ $0.06–0.15
- Caller transcription: up to 3 × $0.017 ≈ $0.05 (less in practice: only the caller's speech is transcribed)
- **Total:** about $0.07–0.21 per call, plus the number's monthly fee.

## Spend log

Add a row whenever money is actually spent or a plan changes.

| Date | What | Amount | Notes |
|---|---|---|---|
| 2026-12-02 | Twilio trial started | $0 | Trial credit |
| 2026-12-02 | Twilio account upgraded | $20 prepaid | Individual compliance profile; auto-recharge setting not confirmed |
| 2026-12-02 | US number +1 689 588 1826 | $1.15 / month | Orlando (689) |
| 2026-12-02 | OpenAI API key created | $0 | Key expires 2027-01-01 |
| 2026-12-02 | OpenAI webhook + Tailscale Funnel set up | $0 | No calls yet |

## Open questions

- Mexico: plan is call forwarding from Fumifaster's 998 number (see [local-test-setup.md](local-test-setup.md#mexico-number-plan-paused)); paused.
- Confirm the per-minute rate of the TwiML Bin route on the first Twilio invoice or usage page.
- Confirm the Mexico inbound rate over Elastic SIP Trunking (the $0.0100/min figure is the Programmable Voice rate).
- Replace the per-minute estimate with real numbers from OpenAI **Usage** after the first test calls.

## How the agent records cost

Since iteration I5 of the call portal, the agent saves each call's cost to Postgres (`cost_lines`, priced with the `price_rates` table, which is seeded from this page). Agent turns and caller transcription are **measured** from OpenAI usage events; the phone line is an **estimate** (started minutes × `PHONE_RATE_SKU`, default `twilio/us_local_inbound_sip`) until the actual Twilio charge is matched. When a price on this page changes, add a new `price_rates` row with the date it takes effect; never edit an old one.
