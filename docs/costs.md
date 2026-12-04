---
aliases: [pricing, budget, Twilio cost, OpenAI cost, cost per call]
reviewed: 2026-12-04
---

# Voice agent costs

Part of the [local phone test setup](local-test-setup.md). This note tracks what the Fumifaster voice agent costs to run: phone numbers, Twilio call minutes, and OpenAI Realtime usage.

**Status (2026-12-03):** Twilio account **upgraded** with $20 prepaid; US number +1 689 588 1826 at $1.15/month; OpenAI project `voice-agent-platform`. The first live call (54 s) cost about **$0.034**: OpenAI $0.022, **confirmed** against OpenAI's usage page, and Twilio about $0.0125, **estimated**. On 2026-12-04 Twilio's call log showed **$0.004** for the SIP leg to OpenAI, matching the estimate, but **$0.00** for the incoming leg, where the estimate is $0.0085. See [First call: estimate against the bill](#first-call-estimate-against-the-bill).

## Running costs per item

This table lists each paid item, its list price and where the price comes from.

| Item | Price (USD) | Basis | Status |
|---|---|---|---|
| Twilio US local number (+1 689 588 1826) | $1.15 / month (toll-free $2.15) | [Twilio US voice pricing](https://www.twilio.com/voice/pricing/us) | Active since 2026-12-02 |
| Twilio call minutes, TwiML Bin route (in use) | $0.0125 / min: receiving on a local number $0.0085 / min plus the `<Dial><Sip>` leg to OpenAI $0.0040 / min (SIP interface). Each leg is billed per started minute. | [Twilio US voice pricing](https://www.twilio.com/en-us/voice/pricing/us), checked 2026-12-03 | Listed; not yet matched to a Twilio charge |
| Twilio inbound minutes, Elastic SIP trunk (not in use) | $0.0034 / min | [Twilio SIP pricing, US](https://www.twilio.com/en-us/sip-trunking/pricing/us) | Listed |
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

- Twilio minutes: 3 × $0.0125 ≈ $0.04 (TwiML Bin route: both legs)
- OpenAI audio: 3 × $0.02–0.05 ≈ $0.06–0.15 (the first call measured about $0.02 for 54 s, with short answers)
- Caller transcription: up to 3 × $0.017 ≈ $0.05 (less in practice: only the caller's speech is transcribed; the first call transcribed 9 s for $0.0026)
- **Total:** about $0.10–0.24 per call, plus the number's monthly fee.

## First call: estimate against the bill

The first live call ran on 2026-12-03 (54 s, 3 agent answers, 2 caller questions). The portal's per-call cost lines were checked the same night against OpenAI's **Usage → Spend categories** page for the `voice-agent-platform` project, which showed only this call (1 request).

This table compares the portal's figure with the provider's for each part.

| Part | Portal (cost lines) | Provider | Match |
|---|---|---|---|
| Tokens, all realtime categories | 2,148 | 2,148 | Exact |
| Realtime audio output | $0.0170 | $0.017 | Yes |
| Caller transcription (`gpt-realtime-whisper`) | $0.0026 | $0.003 | Yes, within rounding |
| Realtime text output | $0.0010 | $0.001 | Yes |
| Realtime audio input | $0.0009 | $0.001 | Yes, within rounding |
| Text input and cached input | $0.0003 | $0 | Yes, within rounding |
| **OpenAI total** | **$0.0217** | **$0.02** (shown rounded) | **Confirmed** |
| Twilio SIP leg to OpenAI (`CA318b…8f24`, 50 s) | $0.0040 | $0.004 | **Confirmed** |
| Twilio incoming leg to +1 689 588 1826 (`CA2e02…cc91`, 53 s) | $0.0085 | $0.00 | **Open**: lower than estimated |
| **Twilio total** | **$0.0125** | **$0.004** shown so far | Partly confirmed |

What changed: the phone estimate used the Elastic SIP trunk rate ($0.0034 / min), but calls come in through a TwiML Bin, which Twilio bills as two legs. Since 2026-12-03 the agent prices one phone line per leg (`PHONE_RATE_SKU`, comma-separated), and the first call was re-priced to match. The Twilio side stays an estimate until the call shows a price in Twilio's **Monitor → Logs → Calls** (both the inbound call and its SIP child call); the call log did not load in the console that night.

Twilio check (2026-12-04, **Monitor → Logs → Calls**, call details): the SIP child call shows Cost $0.004, the same as the list price for one started minute. The parent incoming call shows Cost $0.00, and the account balance still reads $20.00. Twilio may post the incoming leg's price later, or may not have charged it; it is not yet known which. The portal keeps the $0.0085 estimate until a later call or the billing usage page settles it, so the recorded cost errs on the high side.

## Spend log

Add a row whenever money is actually spent or a plan changes.

| Date | What | Amount | Notes |
|---|---|---|---|
| 2026-12-02 | Twilio trial started | $0 | Trial credit |
| 2026-12-02 | Twilio account upgraded | $20 prepaid | Individual compliance profile; auto-recharge setting not confirmed |
| 2026-12-02 | US number +1 689 588 1826 | $1.15 / month | Orlando (689) |
| 2026-12-02 | OpenAI API key created | $0 | Key expires 2027-01-01 |
| 2026-12-02 | OpenAI webhook + Tailscale Funnel set up | $0 | No calls yet |
| 2026-12-03 | First live test call (54 s) | ≈ $0.026–0.034 | OpenAI $0.022 confirmed; Twilio SIP leg $0.004 confirmed; incoming leg shows $0.00 (estimate $0.0085) |

## Open questions

- Mexico: plan is call forwarding from Fumifaster's 998 number (see [local-test-setup.md](local-test-setup.md#mexico-number-plan-paused)); paused.
- Why the first call's incoming leg shows $0.00 in Twilio's call log (estimate $0.0085). Recheck it, and the next call's incoming leg, in Twilio's billing usage page; if incoming minutes really are free on this route, drop `twilio/us_local_inbound_voice` from `PHONE_RATE_SKU`.
- Confirm the Mexico inbound rate over Elastic SIP Trunking (the $0.0100/min figure is the Programmable Voice rate).
- Replace the OpenAI per-minute estimate with an average once there are 10–20 test calls; the first call is too short to generalize.

## How the agent records cost

Since iteration I5 of the call portal, the agent saves each call's cost to Postgres (`cost_lines`, priced with the `price_rates` table, which is seeded from this page). Agent turns and caller transcription are **measured** from OpenAI usage events; the phone line is an **estimate**: started minutes × each rate in `PHONE_RATE_SKU`, one cost line per billed leg. The default, `twilio/us_local_inbound_voice,twilio/us_sip_interface_outbound`, fits the TwiML Bin route; set `twilio/us_local_inbound_sip` for an Elastic SIP trunk. It stays an estimate until the actual Twilio charge is matched. When a price on this page changes, add a new `price_rates` row with the date it takes effect; never edit an old one.
