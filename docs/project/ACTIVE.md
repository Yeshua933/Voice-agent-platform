# Voice agent platform active work

**Next milestone** — Complete one controlled production call with the approved Fumifaster profile while customer forwarding stays off.

**Up:** [Project map](README.md) · [Backlog](BACKLOG.md).

**Status (2026-12-17)** — [Production verification](portal/production-readiness.md) covers the deployed build and local test results. Fumifaster is in Setup with the verified founder as its business owner. Next confirm owner access, the published facts, the spoken privacy notice and the webhook destination. Follow the [onboarding checklist](pilots/fumifaster/go-live.md#first-client-onboarding-checklist).

## Immediate work

### Production infrastructure and safety
- [x] Deploy the services on Lightsail (`voice.whitetower.app`), upgrade host to 4 GB RAM ($24/month), and verify public health, sign-in, and Resend founder email (2026-12-16 to 2026-12-17).
- [x] Ship Business Partner role, approval queue (PR #71), English-on-request, and Hoteles Brisa Nopal demo (PR #72).
- [ ] Point OpenAI webhook from Tailscale Funnel to `https://voice.whitetower.app/webhooks/openai` and verify CrowdSec logs during a controlled production call ([Deploy plan](infrastructure/deploy-plan.md)).
- [ ] Turn on Lightsail automatic snapshots plus nightly `pg_dump`, and verify restart and database restore ([Testing](pilots/fumifaster/testing.md#technical-checks)).
- [ ] Set OpenAI project budget ($5/day, $50/month cap), verify Twilio balance/auto-recharge, and rotate the OpenAI API key before 2027-01-01.

### Partner enrollment and controlled Fumifaster pilot
- [ ] Collect individual email addresses for Yeshua's brother and brother's wife, enroll them in `https://voice.whitetower.app/console/team` as `Business Partner` (and Fumifaster `Settings → Team` if business-specific access is needed), and verify Resend magic-link delivery to their real mailboxes.
- [ ] Approve and purchase a Mexican local Twilio number ($6.25/month) with regulatory bundle ([Go-live](pilots/fumifaster/go-live.md#get-the-mexican-number)).
- [ ] Confirm Fumifaster hours, services, quote rules, and spoken privacy disclosure (gate H2), then complete the controlled low-volume pilot (routing only a few selected/unanswered calls, not the full line) and run the 20 [test scenarios](pilots/fumifaster/testing.md).
- [ ] Test a live bilingual call on [Hoteles Brisa Nopal](pilots/README.md#hotel-chain-demonstration) using a dedicated test destination before recording real audio clips.

### Commercial, branding, and marketing
- [ ] Finalize bilingual US/Mexico brand name, visual theme, and `.com` domain ([Naming, branding, and domains](business/naming-branding-and-domains.md)), then verify Resend sender on the new domain.
- [ ] Produce the first marketing video and client presentation deck with brother's wife using [Product offering and client presentation](business/product-offering-and-client-presentation.md) and the Hoteles Brisa Nopal demo.
- [ ] Validate real pricing (gate G1), formal partner agreement/IP licensing, and Stripe/CFDI billing (gate G2) before charging paid customers ([Startup investment and server costs](financials/startup-investment-and-server-costs.md) · [Platform licensing](business/platform-licensing-and-ventures.md)).

## Blocking decisions

Mexican number: Twilio had no 998/984 numbers; the plan is to buy a Mexican local number ($6.25/month) and forward Fumifaster's 998 line to it, awaiting Yeshua's approval ([go-live](pilots/fumifaster/go-live.md#get-the-mexican-number)). Still unresolved: verified hours, pricing, service area and the actual quote workflow. No caller data or real customer traffic is authorized for the sandbox.

Agreed but unscheduled work, such as the Go scoring worker and paid AI scoring, is in the [backlog](BACKLOG.md). See [phases](roadmap/README.md) for exit criteria and [pilot costs](financials/README.md) for budget assumptions.
