# Voice agent platform active work

**Next milestone** — Complete one controlled production call with the approved Fumifaster profile while customer forwarding stays off.

**Up:** [Project map](README.md) · [Roadmap](ROADMAP.md) · [Backlog](BACKLOG.md).

**Status (2026-12-17)** — [Production verification](technical/production-readiness.md) covers the deployed build and local test results. Fumifaster is in Setup with the verified founder as its business owner. Next confirm owner access, the published facts, the spoken privacy notice and the webhook destination. Follow the [onboarding checklist](operations/pilots/fumifaster/go-live.md#first-client-onboarding-checklist).

## Immediate work

### Production infrastructure and safety
- [x] Deploy the services on Lightsail (`voice.whitetower.app`), upgrade host to 4 GB RAM ($24/month), and verify public health, sign-in, and Resend founder email (2026-12-16 to 2026-12-17).
- [x] Ship Business Partner role, approval queue (PR #71), English-on-request, and Hoteles Brisa Nopal demo (PR #72).
- [x] Ship 20-FAQ hotel demo profile + `load-demo-draft` + inactive-number reassignment (PR #73), configurable per-client Dashboard `/dashboard` (PR #74 & PR #76), in-app Markdown/HTML Docs Hub `/console/docs` + Customer Help Center `/help` + `npm run docs:sync` (PR #75), and production email + password sign-in with `/reset-password` and Account menu password dialog (PR #77).
- [ ] Point OpenAI webhook from Tailscale Funnel to `https://voice.whitetower.app/webhooks/openai` and verify CrowdSec logs during a controlled production call ([Deploy plan](technical/infrastructure/deploy-plan.md)).
- [ ] Turn on Lightsail automatic snapshots plus nightly `pg_dump`, and verify restart and database restore ([Testing](operations/pilots/fumifaster/testing.md#technical-checks)).
- [ ] Set OpenAI project budget ($5/day, $50/month cap), verify Twilio balance/auto-recharge, and rotate the OpenAI API key before 2027-01-01.

### Partner enrollment and controlled Fumifaster pilot
- [x] Enroll Yeshua's brother as `Business Partner` (`partner`) + Fumifaster `owner` on production Lightsail and verify external Resend invite delivery (2026-12-17).
- [ ] Collect brother's wife's email when ready, enroll her in `Console → Team` (or Fumifaster `Settings → Team`), and confirm both partner accounts set their production passwords and sign in cleanly.
- [x] Load the 20-FAQ `Hoteles Brisa Nopal` draft and pre-configured Hotel Demo Dashboard on Lightsail (2026-12-17).
- [ ] Reassign US demo number `+1 689 588 1826` from Fumifaster (toggle Off) to `Hoteles Brisa Nopal · Demo`, publish the 20-FAQ draft, and run a live Spanish + English test call ([Hoteles Brisa Nopal](operations/pilots/README.md#hotel-chain-demonstration)).
- [ ] Approve and purchase a Mexican local Twilio number ($6.25/month) with regulatory bundle ([Go-live](operations/pilots/fumifaster/go-live.md#get-the-mexican-number)).
- [ ] Confirm Fumifaster hours, services, quote rules, and spoken privacy disclosure (gate H2), then complete the controlled low-volume pilot (routing only a few selected/unanswered calls, not the full line) and run the 20 [test scenarios](operations/pilots/fumifaster/testing.md).

### Commercial, branding, and marketing
- [ ] Finalize bilingual US/Mexico brand name, visual theme, and `.com` domain ([Naming, branding, and domains](design/naming-and-domains.md)), then verify Resend sender on the new domain.
- [ ] Produce the first marketing video and client presentation deck with brother's wife using [Client presentation and offering](marketing/client-presentation-and-offering.md) and the Hoteles Brisa Nopal demo.
- [ ] Validate real pricing (gate G1), formal partner agreement/IP licensing, and Stripe/CFDI billing (gate G2) before charging paid customers ([Startup investment and server costs](financials/startup-investment-and-server-costs.md) · [Founder-private governance](private/README.md)).

## Blocking decisions

Mexican number: Twilio had no 998/984 numbers; the plan is to buy a Mexican local number ($6.25/month) and forward Fumifaster's 998 line to it, awaiting Yeshua's approval ([go-live](operations/pilots/fumifaster/go-live.md#get-the-mexican-number)). Still unresolved: verified hours, pricing, service area and the actual quote workflow. No caller data or real customer traffic is authorized for the sandbox.

Agreed but unscheduled work, such as the Go scoring worker and paid AI scoring, is in the [backlog](BACKLOG.md). See [roadmap](ROADMAP.md) for exit criteria and [pilot costs](financials/README.md) for budget assumptions.
