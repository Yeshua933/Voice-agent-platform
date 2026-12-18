# Technical reference

**One-line:** Own living engineering architecture, deployment runbooks, AI provider evaluations, production readiness status, and historical design plans.

**Up:** [Project map](../README.md).

**Status (2026-12-17):** Production stack runs on AWS Lightsail (`voice.whitetower.app`, 4 GB RAM). Source code, migrations, and release `CHANGELOG.md` live in `Yeshua933/Voice-agent-platform`. Review by 2027-02-15.

## Start here

Use this table to open the living technical owner for each subsystem.

| I need to… | Start here |
|---|---|
| Compare shipped features, automated tests, and remaining production checks | [Production readiness](production-readiness.md) |
| Understand Twilio, OpenAI Realtime SIP, Postgres, and the backend topology | [Infrastructure overview](infrastructure/README.md) |
| Deploy, upgrade, or check Lightsail, Caddy, CrowdSec, and backups | [Deploy plan](infrastructure/deploy-plan.md) · [Deploy diagram](infrastructure/deploy-plan.mmd) |
| Compare AI voice models and managed voice providers | [AI options](ai/README.md) |
| Review the call portal data model, flows, and scoring architecture | [Transcript portal](architecture/transcript-portal.md) · [Call measurement and scoring](architecture/call-measurement.md) |
| Review the agent-first screen-aware assistant and reusable `@vap/agent-ui` core | [Agent-first assistant architecture](architecture/agent-first-assistant.md) · [Agent-First App Standard](../../../Templates/Agent-First%20App%20Standard.md) |
| Trace historical build order and original iteration plans | [Portal iterations (history)](history/portal-iterations.md) |

## What belongs here

- **In `technical/`:** Living system architecture, infrastructure and deployment runbooks, AI evaluations, production readiness verification, and clearly labeled historical engineering plans (`technical/history/`).
- **Not here:** Business pricing ([Financials](../financials/README.md)), client onboarding playbooks ([Operations](../operations/README.md)), UI branding ([Design](../design/README.md)), or source code/secrets (code lives in `Yeshua933/Voice-agent-platform`; secrets stay in 1Password and server `.env`).
