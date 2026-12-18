---
aliases:
  - client onboarding playbook
  - how to onboard a new business
  - pilot to live checklist
---

# Client onboarding SOP

**One-line:** Move a new business from initial discovery to controlled live call handling in five gated steps so the AI receptionist never answers a live customer line with unverified facts.

**Up:** [Operations](README.md) · [Project map](../README.md).

**Status (2026-12-17):** Standard operating procedure aligned with the current portal Setup wizard, `Console -> Approvals` workflow, and `/dashboard` Getting Started checklist; validate end-to-end during the Fumifaster controlled pilot. Review by 2027-02-15.

## Stage 1: Discovery and intake

1. Collect verified business facts from the client owner: operating hours, address/service area, top 10–20 caller questions, pricing or quote boundaries, escalation rules, and whether callers need English on request.
2. Confirm the spoken AI and privacy disclosure text with the client ([Privacy and call consent](../legal/privacy-and-call-consent.md)).
3. Confirm whether the client starts on a **controlled low-volume pilot** (selected or after-hours/unanswered forwarded calls) before forwarding their main line.

## Stage 2: Portal setup and Knowledge draft

1. Create the business in `Console -> Businesses` (or submit a partner onboarding proposal into `Console -> Approvals`).
2. Invite the client owner (and any team members) with individual emails so each person sets their own password.
3. Enter business facts, FAQs, greeting, hours, and boundaries in the Setup wizard / Knowledge draft, and configure the client's `/dashboard` preset (`Standard`, `Hotel / Hospitality`, or `Home services`).
4. Review the draft against Phase 1 boundaries: remove any promises of automated booking writes, payments, or WhatsApp delivery ([Platform overview](../product/platform-overview.md)).

## Stage 3: Phone line and technical review

1. Assign a verified Twilio number (US demo line or approved Mexican local number with regulatory bundle).
2. Technical admin (`platform_owner`) reviews and publishes the Knowledge draft and confirms the phone assignment.
3. Keep the business in `Setup` mode (which accepts only the designated test caller for 10 minutes) until testing passes.

## Stage 4: Controlled test calls and Go Live

1. Run at least 5–10 realistic test calls covering normal questions, out-of-scope questions, callback capture, and (if enabled) switching from Spanish to English.
2. Inspect call transcripts, quality scores, and Follow-up board entries inside `/dashboard` and `/calls`.
3. Once at least one ended test call passes on the published version and the client owner approves, switch the business to `Live` and activate call forwarding for the agreed traffic slice.

## Stage 5: First-week review

1. Review transcripts and unanswered questions after the first 48 hours and again at Day 7.
2. Add missing FAQs as a new draft, confirm with the client owner and technical review, and publish.
3. Confirm the client team is clearing open Follow-ups daily and knows how to open `/help` for self-service guides.

## Related

- [Fumifaster go-live checklist](pilots/fumifaster/go-live.md)
- [Fumifaster testing](pilots/fumifaster/testing.md)
- [Privacy and call consent](../legal/privacy-and-call-consent.md)
