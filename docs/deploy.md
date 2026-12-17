# Deploying to the Lightsail host

How to run the agent, portal, scoring worker and Postgres in production on the shared Lightsail host at `voice.whitetower.app`. The plan, the decisions and the cutover live in the vault note `SyncedProjects/voice-agent-platform/infrastructure/deploy-plan.md`.

**Status (2026-12-16):** implemented in this repository; not deployed yet. Checked with a local Podman run of the image: migrations ran, `/health` answered 200, the portal served `/sign-in`, the worker started with the fake reviewer. Memory at idle: agent about 115 MB, portal about 145 MB, worker about 95 MB, Postgres about 45 MB.

## What runs

The files and what each one does:

| File | Purpose |
|---|---|
| `Dockerfile` | One image for agent, portal and worker. The portal is built; the rest runs through `tsx`, as in development. |
| `deploy/docker-compose.prod.yml` | `postgres` (internal only), a one-shot `migrate`, `agent`, `portal`, `worker`, with memory limits and Traefik labels |
| `deploy/deploy.sh` | Pulls an image, restarts the stack and waits for the agent's `/health` |
| `.github/workflows/deploy.yml` | Builds the image on GitHub and pushes it to GHCR; deploys from the self-hosted runner only when the repository variable `DEPLOY_ENABLED` is `true` |

Traefik routes `voice.whitetower.app/webhooks/openai` and `/health` to the agent and everything else to the portal. No container publishes a host port, because `todo-app-web-1` already holds 3100.

## First setup on the host

Prerequisites: SSH to the host, the shared Traefik running on `firefly-iii_firefly-network`, and the secrets in LastPass.

1. `sudo mkdir -p /opt/voice-agent-platform && sudo chown ubuntu: /opt/voice-agent-platform`
2. Create `/opt/voice-agent-platform/.env` (mode 600) from `.env.example` with production values: new `POSTGRES_PASSWORD`, `POSTGRES_RUNTIME_PASSWORD` and `BETTER_AUTH_SECRET`, `PORTAL_URL=https://voice.whitetower.app`, the OpenAI key and webhook secret, `PLATFORM_ADMIN_EMAILS`, `SCORING_REVIEWER=fake`, `BILLING_PROVIDER=fake`, `MAIL_PROVIDER=outbox` (or `MAIL_PROVIDER=resend` with `RESEND_API_KEY` and `MAIL_FROM`, once the sending domain is verified in Resend). Leave `SEED_OWNER_PASSWORD` empty: production is not seeded. Never commit this file.
3. Register a GitHub Actions runner for this repository with the labels `linux, x64, voice-prod`, then set the repository variable `DEPLOY_ENABLED=true`.
4. Deploy by hand once: `deploy/deploy.sh ghcr.io/yeshua933/voice-agent-platform:<sha>`. Expected result: `Agent healthy: …`.

## Rollback

Run `deploy/deploy.sh` with the previous image tag (stored in `/opt/voice-agent-platform/.deployed-image` before the change). The database volume `voice-agent-platform_pgdata` survives restarts and redeploys.
