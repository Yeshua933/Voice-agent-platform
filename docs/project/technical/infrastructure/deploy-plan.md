---
reviewed: 2026-12-17
status: in progress
aliases: deploy plan, go live hosting, voice.whitetower.app, put the voice platform on a domain, Lightsail deploy
---

# Voice platform deploy plan (Lightsail, own hostname)

> **Summary:** Run the agent, portal, scoring worker and Postgres as containers on the shared 4 GB Lightsail host, behind the shared Traefik on one hostname, then point OpenAI's webhook at it; Twilio does not change.

**Up:** [Infrastructure](README.md) · [Fumifaster go-live](../../operations/pilots/fumifaster/go-live.md). Host facts: [[SyncedProjects/budget/documentation/technical/architecture/production-architecture#Lightsail host (checked 2026-12-16)|Lightsail host]].

**Deployment check on 2026-12-17** — [Application deployment](https://github.com/Yeshua933/Voice-agent-platform/actions/runs/50063992278) completed and the running image matched `26a683d`. On `voice.whitetower.app`, `/health` and `/sign-in` returned 200. Signed-out requests to `/setup` and `/console/onboarding` returned 307 to sign-in. Earlier checks saw the same protection on `/calls` and a 200 response on `/sign-up` with trials unavailable. Health only checks agent liveness. [Production verification](../production-readiness.md) lists the remaining checks.

**Status (2026-12-16)** — The production agent, portal, worker and database were running on Lightsail. The public health and sign-in pages returned HTTP 200. Resend delivered the founder sign-in email. Billing still uses the fake provider. See [pilot readiness](../../operations/pilots/fumifaster/go-live.md) before forwarding calls. Voice webhook cutover and a live call were not verified in this check. The original plan below was checked against `71070a5`, the live host and public DNS on 2026-12-16.

## First platform owner

On 2026-12-16 the operator ran the one-time owner setup inside the production portal container. A database check confirmed one platform owner and one audit entry. The command invalidated earlier sign-in links for that mailbox. A later production check confirmed that the founder mailbox was verified. The setup command does not send an email.

[Application PR #66](https://github.com/Yeshua933/Voice-agent-platform/pull/66) contains the [server setup procedure](https://github.com/Yeshua933/Voice-agent-platform/blob/7de16e11e7f1e3848b5b6834b4bee172eed17830/docs/deploy.md#first-platform-owner). After that deployment, only a staff record grants console access. The portal ignores `PLATFORM_ADMIN_EMAILS`. Manage further staff through the console. Do not rerun first-owner setup on this installation.

## Target layout

The diagram shows the intended public routes. The first sandbox call used Fedora behind Tailscale Funnel. Confirm which webhook OpenAI currently targets before changing routing.

```mermaid
flowchart LR
  caller["Caller"] --> twilio["Twilio number\n(no change)"]
  twilio --> openai["OpenAI Realtime SIP"]
  openai -->|"signed webhook\nPOST /webhooks/openai"| traefik
  owner["Business owner\nbrowser"] -->|"HTTPS"| traefik
  subgraph host["Lightsail 4 GB host (shared)"]
    traefik["Shared Traefik\nvoice.whitetower.app"]
    traefik -->|"/webhooks/openai, /health"| agent["agent\n(planned)"]
    traefik -->|"everything else"| portal["portal\n(planned)"]
    agent --> pg[("Postgres 17\ninternal only\n(planned)")]
    portal --> pg
    worker["scoring worker\n(planned)"] --> pg
  end
  agent -.->|"sideband WebSocket"| openai
```

*Takeaway: one hostname, two path routes. Only the OpenAI webhook URL changes at cutover; Twilio keeps dialing OpenAI's SIP address.* The diagram is not rendered to an image yet; Obsidian renders the block.

## Decisions for Yeshua

The following decisions and steps are the original deployment plan. Use the dated checks above for execution status. Do not repeat initial provisioning or overwrite existing production data.

These choices need an answer before or during the work. The recommendation is listed first.

| Decision | Recommendation | Alternative |
|---|---|---|
| Hostname | `voice.whitetower.app`: free, the zone is already on Cloudflare, Traefik already issues certificates for it | Buy a product domain now; the licensing note says each venture owns its own brand domain, so this can wait until a brand exists |
| DNS record | A record `voice` → 44.197.34.173, DNS only (grey cloud), like the other records | Cloudflare proxy (orange) would break Traefik's TLS challenge and hide caller IPs |
| Database | Fresh production database; Fumifaster set up again through the portal | Copy the Fedora dev database (has seed and test users; not recommended) |
| Backups | Turn on Lightsail automatic snapshots (estimate: a few dollars a month) plus a nightly `pg_dump` kept on the host | `pg_dump` only |

## Steps

The steps run in order. Steps marked **needs OK** change something outside the repository.

1. **Repository (one PR).** Add a `Dockerfile` that builds one image for agent, portal and worker; add `docker-compose.prod.yml` with the three services and `postgres:17` on an internal network with a volume and memory limits; add Traefik labels on `firefly-iii_firefly-network` for `voice.whitetower.app` (path routes above, certresolver `letsencrypt`); add a migration step; add a GitHub Actions workflow that builds to GHCR and deploys through a self-hosted runner, the same pattern as the todo app. The agent must not publish port 3100: `todo-app-web-1` already holds it.
2. **Server setup.** Create `/opt/voice-agent-platform` with a production `.env` built from LastPass (new `BETTER_AUTH_SECRET`, new database passwords, `PORTAL_URL=https://voice.whitetower.app`, `SCORING_REVIEWER=fake`, `BILLING_PROVIDER=fake`, `MAIL_PROVIDER=outbox`). Register a GitHub runner for the repository. The `.env` never goes into git or the vault.
3. **DNS (needs OK).** Add the Cloudflare A record. Expected result: `dig +short voice.whitetower.app` returns 44.197.34.173.
4. **Deploy and smoke check.** Expected results: `https://voice.whitetower.app/health` answers 200, the portal login page loads, the worker log shows it polling, and host memory still has more than 1 GB available.
5. **Cutover (needs OK).** In the OpenAI project `voice-agent-platform`, change the webhook URL from the Funnel address to `https://voice.whitetower.app/webhooks/openai`; if OpenAI issues a new signing secret, put it in the server `.env` and LastPass. Make one test call to +1 689 588 1826. Rollback: point the webhook back at the Funnel URL and start the agent on Fedora.
6. **Operations.** Turn on backups, then update [go-live](../../operations/pilots/fumifaster/go-live.md), `docs/local-test-setup.md` and the costs log.

## Risks and checks

- **CrowdSec WAF.** The shared Traefik runs a CrowdSec middleware on every entrypoint. It fails open, but its rules could flag OpenAI's webhook POSTs. Check the CrowdSec log during the test call; add an exclusion for `/webhooks/openai` if needed.
- **Webhook latency.** OpenAI waits for the agent to accept the call. Memory was the risk on the 2 GB plan; on 4 GB about 1.8 GB stayed free after 7 hours (2026-12-16).
- **Shared host.** A bad deploy can affect budget and todo. Memory limits on each container contain that.

## Not covered

Mexican number, owner-confirmed facts and the privacy notice are tracked in [go-live](../../operations/pilots/fumifaster/go-live.md), not here.
