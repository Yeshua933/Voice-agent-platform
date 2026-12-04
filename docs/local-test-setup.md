---
aliases: [test call setup, phone test, LastPass env, Tailscale Funnel, webhook setup, Twilio trial setup]
reviewed: 2026-12-03
---

# Local phone test setup

How to run the Fumifaster voice agent on the Fedora computer and reach it with a real phone call, using LastPass for secrets, Tailscale Funnel for the public URL and a Twilio number connected through a TwiML Bin. It sits under the [project README](../README.md); prices live in [costs.md](costs.md).

**Status (2026-12-03):** all steps are **done and verified**. The first live call on 2026-12-03 went through Twilio, OpenAI, the agent, Postgres, the portal and the scoring job; see [First live call](#first-live-call-2026-12-03). Run the agent from the current code (step 4), not from the original prototype checkout.

## How a test call flows

Audio goes straight between Twilio and OpenAI; this app only receives the signed webhook, accepts the call and sends the greeting.

```mermaid
sequenceDiagram
    autonumber
    participant Caller as Caller's phone
    participant Twilio as Twilio number
    participant OpenAI as OpenAI Realtime (SIP)
    participant Funnel as Tailscale Funnel
    participant App as Voice agent (port 3100)
    Caller->>Twilio: Calls +1 689 588 1826
    Twilio->>OpenAI: TwiML Bin dials sip:proj_…@sip.api.openai.com
    OpenAI->>Funnel: POST /webhooks/openai (signed, realtime.call.incoming)
    Funnel->>App: Forwards to 127.0.0.1:3100
    App->>App: Verify signature with OPENAI_WEBHOOK_SECRET
    App->>OpenAI: Accept call with Spanish instructions
    App->>OpenAI: Sideband WebSocket: send greeting
    OpenAI-->>Caller: Agent speaks Spanish (audio flows Twilio ⇄ OpenAI)
```

Editable source: [call-flow.mmd](call-flow.mmd). Steps 1–2 are Twilio configuration; steps 3–8 are implemented in `apps/agent/src/server.ts`. All of it was exercised by the first live call on 2026-12-03. Not shown: the agent also records the call and each transcript line in Postgres, the portal shows them live, and the worker scores the call after it ends.

## Accounts and identifiers

This table lists the non-secret identifiers used in the setup. Secrets are only in LastPass and `.env`.

| Item | Value | Where it lives |
|---|---|---|
| OpenAI project | `voice-agent-platform` (`proj_enxLaTYwHycKivYo8RXQWZNd`) | platform.openai.com → Settings → Project |
| OpenAI webhook | `voice-agent-platform`, event `realtime.call.incoming` | Project settings → Webhooks |
| Public webhook URL | `https://fedora.tail9f0e17.ts.net/webhooks/openai` | Tailscale Funnel → `127.0.0.1:3100` |
| SIP address for Twilio | `sip:proj_enxLaTYwHycKivYo8RXQWZNd@sip.api.openai.com;transport=tls` | TwiML Bin `voice-agent-openai-sip` |
| Test phone number | +1 689 588 1826 (Orlando, US local, $1.15/month) | Twilio → Phone Numbers; "A call comes in" → TwiML Bin `voice-agent-openai-sip` |
| LastPass entries | `Voice Agent/OPENAI_API_KEY`, `Voice Agent/OPENAI_WEBHOOK_SECRET` (value in the password field) | LastPass vault |
| Twilio account | Upgraded (paid) on 2026-12-02; Individual compliance profile; $20 prepaid. Auto-recharge setting not confirmed. | console.twilio.com → Billing |

## Prerequisites

- Node.js 22+ and npm.
- LastPass CLI (`lpass`), logged in: `lpass login --trust <your-email>`.
- Tailscale on this computer, with Funnel enabled for the tailnet (done 2026-12-02). Funnel commands need `sudo` unless you ran `sudo tailscale set --operator=$USER`.
- An OpenAI API key that can use `gpt-realtime-2.1-mini`. The current key **expires 2027-01-01**.

## Steps

1. **Store secrets in LastPass** (done). Each command prompts for the value, so nothing lands in shell history.

   ```bash
   lpass add --sync=now --password "Voice Agent/OPENAI_API_KEY"
   lpass add --sync=now --password "Voice Agent/OPENAI_WEBHOOK_SECRET"
   ```

   Expected: `lpass ls "Voice Agent"` shows exactly those two entries. The webhook secret starts with `whsec_` and is shown by OpenAI only once.

2. **Install and test** (done).

   ```bash
   npm install
   npm test
   ```

   Expected: `# pass 3`, `# fail 0`.

3. **Build `.env` from LastPass** (done). Port 3000 is used by another app on this computer, so the agent uses **3100**.

   ```bash
   umask 077 && {
     echo "OPENAI_API_KEY=$(lpass show --password 'Voice Agent/OPENAI_API_KEY')"
     echo "OPENAI_WEBHOOK_SECRET=$(lpass show --password 'Voice Agent/OPENAI_WEBHOOK_SECRET')"
     echo "OPENAI_REALTIME_MODEL=gpt-realtime-2.1-mini"
     echo "PORT=3100"
   } > .env
   ```

   Expected: `.env` has mode `-rw-------` and `git check-ignore .env` prints `.env`.

4. **Start the database, the agent and the scoring job** (done 2026-12-03). They run from a terminal or a Claude session, **not as a service**, so start them again after every reboot or session end. Use a checkout of the current `main`. The original checkout at `~/Projects/Apps/voice-agent-platform` was still on the first prototype on 2026-12-03; that version answers calls but writes nothing to the database or the portal. On this computer the agent worktree `~/Projects/.worktrees/Voice-agent-platform` is current; its `.env` needs the three `OPENAI_*` lines from step 3.

   ```bash
   cd ~/Projects/.worktrees/Voice-agent-platform
   npm run db:up
   PORT=3100 npm run dev -w apps/agent
   ```

   In a second terminal, so calls get a score and summary:

   ```bash
   cd ~/Projects/.worktrees/Voice-agent-platform
   npm run worker
   ```

   Expected: `Listening on port 3100` and `Scoring worker started (reviewer: fake-reviewer-v1)`. `curl localhost:3100/health` returns `{"status":"ok"}`. The portal (`npm run dev -w apps/portal`, http://127.0.0.1:3300) shows calls as they happen.

5. **Open the public URL with Tailscale Funnel** (done). The setting survives reboots.

   ```bash
   sudo tailscale funnel --bg 3100
   tailscale funnel status
   ```

   Expected: `https://fedora.tail9f0e17.ts.net (Funnel on)` → `proxy http://127.0.0.1:3100`. An unsigned test request is rejected, which proves the URL is reachable:

   ```bash
   curl -X POST https://fedora.tail9f0e17.ts.net/webhooks/openai -d '{}'
   ```

   Expected: `Invalid webhook` (HTTP 400). Turn it off with `sudo tailscale funnel --bg 3100 off`.

6. **Get a Twilio number** (configured 2026-12-02). The account was upgraded, so there is no English trial notice and any phone can call. Number: **+1 689 588 1826** (Orlando area code 689, $1.15/month).

7. **Connect the number to OpenAI** (done; header added and verified 2026-12-03).
   - **TwiML Bin (in use).** TwiML Bin `voice-agent-openai-sip` holds the content below and is the number's "A call comes in" handler. A TwiML Bin is a small piece of Twilio-hosted call instructions.

     ```xml
     <?xml version="1.0" encoding="UTF-8"?><Response><Dial><Sip>sip:proj_enxLaTYwHycKivYo8RXQWZNd@sip.api.openai.com;transport=tls?X-Called-Number={{To}}</Sip></Dial></Response>
     ```

     The agent picks the business by the number that was called. With a TwiML Bin, the SIP `To` header names OpenAI's address, not the Twilio number, so `?X-Called-Number={{To}}` adds the called number as a custom header; Twilio fills in `{{To}}`. If the agent log shows `Rejecting call rtc_…: unknown called number`, the header did not arrive.

     When editing the bin, check the end of the content: the Twilio editor auto-closes tags while you type, which once left `</Response>>` and made Twilio report "Your TwiML syntax is invalid". The editor shows **Valid Voice TwiML** when it is right.

   - The Numbers page says "Compliance required: Complete A2P registration". That is for sending text messages only; the number shows **Voice enabled** and calls work.

   - **Elastic SIP Trunk (planned, still valid).** The README's trunk setup: a trunk with that SIP address as the origination URI, with the number attached. Use it later if the TwiML Bin route is limiting.

8. **Make the test call** (done 2026-12-03). Make sure steps 4 and 5 are up, open http://127.0.0.1:3300/calls signed in as `owner@fumifaster.test`, call +1 689 588 1826 and ask in Spanish about services, hours and a price. Expected: a Spanish greeting from "el asistente virtual de Fumifaster"; it declines to invent prices and points to the published phone number. The agent log shows `Accepted call rtc_… for tenant fumifaster`, `greeting completed` and `ended`; the call appears live in the portal with its transcript, and the worker log shows `Scored call …` within seconds of hang-up.

## First live call (2026-12-03)

The first real call through the current code, at revision `6ad2306` (portal P6) on Fedora, with a real phone calling the Twilio number. Evidence: agent and worker logs, and the `calls`, `transcript_lines` and `score_jobs` rows.

This checklist compares each part's expected and observed result.

| Part | Expected | Observed |
|---|---|---|
| Twilio → OpenAI → webhook | Call accepted for Fumifaster | `Accepted call rtc_u0_… for tenant fumifaster`: the `X-Called-Number` header arrived |
| Greeting | Spanish greeting | `greeting completed`; "Hola, gracias por llamar a Fumifaster. Soy el asistente virtual…" |
| Transcript | Both sides saved in order | 5 lines (3 agent, 2 caller), shown live in the portal |
| Privacy | Caller stored as last 4 digits | Stored masked |
| Hours question | Published hours | Gave Monday–Saturday, 7:00–20:00, as the published schedule |
| Price question | Refuses to invent a price | Said it has no published prices and will not invent them; pointed to the business's number |
| Call end | Call marked ended | Ended after 54 s |
| Scoring | Score within seconds | Scored 73 by the fake reviewer, about 0.2 s after the call ended |

Found on the call: the agent starts every answer with "Soy el asistente virtual de Fumifaster", which sounds repetitive. The instructions should say to introduce itself in the greeting only.

## Troubleshooting

This table lists problems already seen during setup and their fixes.

| Symptom | Cause | Fix |
|---|---|---|
| `lpass show` says "Could not find specified account(s)" | Entry saved under a different name | `lpass ls "Voice Agent"` and use the listed name or ID |
| `lpass add` opens nano | No `--password` flag, so it edits the whole entry | Paste the value, then Ctrl+X, Y, Enter |
| `EADDRINUSE :::3000` | Another app uses port 3000 | Set `PORT=3100` in `.env` |
| "Funnel is not enabled on your tailnet" | Funnel not enabled in the Tailscale admin | Open the link it prints and click **Enable Funnel** |
| "Access denied: serve config denied" | Changing Tailscale settings needs root | `sudo tailscale set --operator=$USER` once |
| OpenAI webhook event list shows only `safety.*` | Created at organization level | Create it under **Project** settings → Webhooks |

## Mexico number plan (paused)

This is the plan for a local number in Mexico; it is on hold as of 2026-12-02.

- Twilio had **no 998 (Cancún) or 984 (Playa del Carmen)** numbers available. A Mexico City (55) mobile number is $15/month; Mexico local numbers list at $6.25/month and need a regulatory bundle.
- **Preferred plan:** Fumifaster forwards their existing 998 number to the Twilio number, so customers keep the number they know. Common Mexican carrier codes: `*21*<number>#` forwards all calls, `*67*<number>#` when busy, `*61*<number>#` when unanswered; `##002#` cancels all forwarding. Confirm the codes with the carrier before relying on them.

## Open items

- Stop the agent repeating "Soy el asistente virtual de Fumifaster" in every answer.
- Gate H1's second half: an anonymized recording of a real call's events for the test fixtures. Not captured on the first call.
- Check the Twilio auto-recharge setting and the remaining prepaid balance.
- Run the agent as a service so it survives reboots (today it runs from a terminal).
- Mexican number (984 Playa del Carmen or 998 Cancún) needs an upgraded Twilio account and a regulatory bundle; see [costs.md](costs.md).
- Replace or extend the OpenAI key before 2027-01-01.
