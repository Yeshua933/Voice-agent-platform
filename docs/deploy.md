# Deploying to the Lightsail host

How to run the agent, portal, scoring worker and Postgres in production on the shared Lightsail host (4 GB RAM, 2 vCPU) at `voice.whitetower.app`. The full deployment plan, host sizing, and cutover checklist live in Vault note `SyncedProjects/voice-agent-platform/technical/infrastructure/deploy-plan.md` (synced locally at `docs/project/technical/infrastructure/deploy-plan.md`).

**Verified 2026-12-17** — Production is deployed on Lightsail through [PR #79](https://github.com/Yeshua933/Voice-agent-platform/pull/79) (`Business Partner` + approvals, `English on request`, 20-FAQ `Hoteles Brisa Nopal` demo + `load-demo-draft`, configurable `/dashboard`, `/console/docs` + `/help` + startup domain layout, production email + password sign-in with `/reset-password`, and live Resend email delivery). Public `/health`, `/sign-in`, and `/reset-password` return `200`; protected `/dashboard`, `/console/docs`, and `/help` redirect signed-out requests (`307`). Production OpenAI webhook cutover and a live production telephone call remain pending final sign-off.

**Earlier local check** — Checked with a local Podman run of the image: migrations ran, `/health` answered 200, the portal served `/sign-in`, the worker started with the fake reviewer. Memory at idle: agent about 115 MB, portal about 145 MB, worker about 95 MB, Postgres about 45 MB.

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
2. Create `/opt/voice-agent-platform/.env` (mode 600) from `.env.example` with production values: new `POSTGRES_PASSWORD`, `POSTGRES_RUNTIME_PASSWORD` and `BETTER_AUTH_SECRET`, `PORTAL_URL=https://voice.whitetower.app`, the OpenAI key and webhook secret, `SCORING_REVIEWER=fake`, `BILLING_PROVIDER=fake`, `MAIL_PROVIDER=outbox` (or `MAIL_PROVIDER=resend` with `RESEND_API_KEY` and `MAIL_FROM`, once the sending domain is verified in Resend). Leave `SEED_OWNER_PASSWORD` empty: production is not seeded. Never commit this file.
3. Register a GitHub Actions runner for this repository with the labels `linux, x64, voice-prod`, then set the repository variable `DEPLOY_ENABLED=true`.
4. Deploy by hand once: `deploy/deploy.sh ghcr.io/yeshua933/voice-agent-platform:<sha>`. Expected result: `Agent healthy: …`.

## First platform owner

After migrations, run this once on the host with the intended owner's exact mailbox. Use a new address that has no portal account. Check the spelling before pressing Enter.

```sh
cd /opt/voice-agent-platform
docker compose -f docker-compose.prod.yml exec -T portal node --import tsx /app/packages/db/scripts/cli.ts bootstrap-owner founder@example.com
```

The command creates an unverified login, the owner role and an audit entry in one transaction. It refuses an existing account, an existing owner or a previous bootstrap. It invalidates earlier sign-in links for that address and sends no email. Request a fresh link at [Sign in](https://voice.whitetower.app/sign-in) and verify that the business console opens. Add further platform staff from the console.

On upgrades, check existing owners before running the command. Existing staff rows remain effective. Remove the obsolete `PLATFORM_ADMIN_EMAILS` setting from the host environment. Sign-in no longer creates or restores staff roles. If an existing login needs promotion and there is no owner, review it on the server before any manual recovery.

## Rollback

Run `deploy/deploy.sh` with the previous image tag (stored in `/opt/voice-agent-platform/.deployed-image` before the change). The database volume `voice-agent-platform_pgdata` survives restarts and redeploys.

## Test a setup business

In the business portal, open Calls → Getting started. A verified business owner, published hours and services, a disclosure in the greeting, a ready plan and an active number are required. Enter the phone you will call from with its country code and choose **Allow test calls**. Call the assigned number within ten minutes with caller ID enabled. A new entry replaces the previous caller. The portal and agent must share the same `BETTER_AUTH_SECRET`. Only a keyed hash of the test number is stored for this check.

The check relies on the caller ID presented by the carrier. It is a routing filter, not proof of identity. If forwarding changes caller ID, test the direct number first. For the local console replay use the fixture caller `+15555550199`. After publishing a new version during setup, finish a new test call on that version. Confirm the team step and choose **Go live** only after the business approves the answers and forwarding is ready. Existing live businesses retain their current routing.

## Recover an imported pilot

A migration marked older businesses live. Check the onboarding board before forwarding calls. For an imported live business with no recorded calls, a platform owner can choose **Move to setup** in Console → Onboarding. Confirming this action blocks ordinary calls until the business goes live again.

If the organization has zero members, open Console → Businesses → the business → Users and roles. Enter a verified portal email, review the address and business, then choose **Assign owner**. This grants business access only. Both recovery actions are audited. Use the existing team settings for organizations that already have members.

## Load or refresh a demo draft on production

To update a demo business's Knowledge draft and default Dashboard configuration from a checked-in JSON profile without auto-publishing:

```sh
cd /opt/voice-agent-platform
docker compose -f docker-compose.prod.yml exec -T portal node --import tsx /app/packages/db/scripts/cli.ts load-demo-draft brisa-nopal-demo /app/docs/demos/brisa-nopal.json
```

Review and publish the draft from the portal before testing calls.

## Password setup for invited users

Production enables email + password sign-in for invited/provisioned accounts while keeping public self-signup off. After inviting a partner or client owner in Console → Team or Settings → Team:

1. They can click **Set or forgot password?** on `https://voice.whitetower.app/sign-in` to receive a Resend password setup link for `/reset-password`.
2. Or sign in once via magic link and open **Account menu → Set or change password** to create their password directly inside the portal.
