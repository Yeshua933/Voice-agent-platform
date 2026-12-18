# Voice agent infrastructure

**One-line:** Twilio connects the public phone network to OpenAI over SIP; a minimal Node.js backend controls sessions without relaying audio.

**Up:** [Technical reference](../README.md) · [Project map](../../README.md).

**Status (2026-12-17)** — The services run on Lightsail. The diagram shows the intended call path. The production webhook destination and the first full call still need verification. See [deployment evidence](deploy-plan.md).

## System connections

The diagram separates telephone audio from server-side application control.

```mermaid
flowchart TD
    C[Caller] <-->|Telephone| T[Twilio number and SIP route]
    T <-->|SIP signaling and media| O[OpenAI Realtime]
    O -->|Signed incoming-call webhook| B[TypeScript backend]
    B -->|HTTPS accept with business context| O
    B <-->|Sideband WebSocket events| O
    B <-->|Published profile and call events| D[(PostgreSQL)]
    D <-->|Jobs and scores| W[Scoring worker]
    D <-->|Calls and business settings| P[Portal]
    P <-->|HTTPS and live text| N[Business operator]
```

The [original SIP guide](https://developers.openai.com/api/docs/guides/voice-sip?api=realtime) was consulted on 2026-12-01. Audio travels between the carrier and OpenAI. The agent handles control events and persists text and usage. The worker and portal share PostgreSQL.

## Service responsibilities

| Component | Responsibility |
|---|---|
| Twilio and OpenAI Realtime | Route the call over SIP and carry audio. The sandbox used a TwiML Bin. Confirm the actual route before selecting its cost model. |
| TypeScript agent | Verify signatures, resolve the called number, enforce call restrictions, load published context and capture events. |
| PostgreSQL | Store business versions, access records, call text, usage, jobs and audit history. |
| Portal | Manage onboarding, permissions, knowledge, billing, live calls and follow-ups. Resend handles production sign-in mail. |
| Worker | Process after-call jobs. A simulated review verifies the workflow only. |

## Hosting target

The [deployment record](deploy-plan.md) covers the running stack behind Traefik. The figures below are sizing assumptions from before deployment.

The first always-on home is the shared Lightsail host, upgraded to 4 GB on 2026-12-16 so the stack fits. Host details: [[SyncedProjects/budget/documentation/technical/architecture/production-architecture#Lightsail host (checked 2026-12-16)|Lightsail host]].

The following table lists the measured or estimated memory for each piece of the stack (Fedora, 2026-12-16).

| Piece | Memory | Basis |
|---|---|---|
| Agent (port 3100 locally) | about 45 MB | measured |
| Portal, production build | about 100 to 150 MB | estimate; 330 MB in Vite dev mode |
| Scoring worker | about 60 MB | estimate; calls OpenAI, no local model |
| Postgres 17 | about 40 to 130 MB | measured idle; database 7.6 MB |

Host port 3100 is already published by `todo-app-web-1`, so the agent should sit behind the shared Traefik on its own hostname, not on a published port. Steps and decisions: [Deploy plan](deploy-plan.md).

## Call setup

1. Twilio routes the attached number to the OpenAI project SIP URI using TLS.
2. OpenAI sends a realtime.call.incoming event to the backend HTTPS webhook.
3. The backend checks the signature and duplicate call ID, resolves the business and enforces eligibility before accepting with the published instructions.
4. The backend opens a sideband WebSocket using the call ID and requests a greeting.
5. The agent handles enabled tools and persists conversation events. The portal streams updates and the worker processes completed calls.

See [AI options](../ai/README.md) and [costs](../../financials/README.md) for provider selection and budget.

## Security and scaling

Use a dedicated sandbox number and API project, secrets in environment variables/secret manager, webhook signature validation, bounded request bodies and timeouts. Do not log audio, transcripts, headers or caller identities. Before live use establish lawful privacy disclosures, retention, access control, owner approval, failover and spending limits. Before a second tenant, repeat the [routing and isolation checks](../../operations/pilots/fumifaster/testing.md#technical-checks) with separate numbers. Never trust a caller-provided tenant ID.

References: [Twilio trunking](https://www.twilio.com/docs/sip-trunking), [OpenAI server controls](https://developers.openai.com/api/docs/guides/voice-server-controls?api=realtime), accessed 2026-12-01.
