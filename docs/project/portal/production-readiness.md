# Voice platform features and production verification

**Reviewed 2026-12-17** · [Project map](../README.md) · [Pilot checklist](../pilots/fumifaster/go-live.md) · [Test cases](../pilots/fumifaster/testing.md)

**Keep customer forwarding off.** The application is deployed. The only documented telephone call used the Fedora sandbox. Fumifaster is now in Setup. The production database confirms the status and owner. Ordinary-call refusal still needs a controlled test. Verify routing before making a call. The [pilot record](../pilots/fumifaster/go-live.md) owns the tenant state and the order of approvals.

## What was observed

| When and where | Result | What remains unproven |
|---|---|---|
| Dec 3, US test number and Fedora | One 54-second Spanish call went through Twilio, OpenAI SIP and the signed Funnel webhook to Postgres, the portal and scoring. Estimated total about USD 0.03. [Call record](https://github.com/Yeshua933/Voice-agent-platform/blob/26a683dfd2d07e48339f05bc2b6233cecfb48bb4/docs/local-test-setup.md#first-live-call-2026-12-03) and [cost reconciliation](https://github.com/Yeshua933/Voice-agent-platform/blob/26a683dfd2d07e48339f05bc2b6233cecfb48bb4/docs/costs.md) | Mexican forwarding, production webhook, answer quality across scenarios and cost at scale |
| Dec 16, Lightsail | Agent, portal, worker and Postgres running. Resend delivered a founder link. One platform owner and an audit entry were confirmed after server bootstrap. The mailbox was later verified. | Business ownership, delivery to a client, complete sign-in and invitation flows across devices |
| Dec 17, Lightsail | [Deployment](https://github.com/Yeshua933/Voice-agent-platform/actions/runs/50063992278) reached image `26a683d`. Public health and sign-in returned 200. Protected setup and onboarding redirected signed-out requests. [Deployment checks](../infrastructure/deploy-plan.md) | Database recovery, worker throughput, call acceptance, live transcripts and forwarding rollback |
| Dec 17, partner and hotel releases | [Partner deployment](https://github.com/Yeshua933/Voice-agent-platform/actions/runs/50082250318) added the approval queue. The [hotel release](https://github.com/Yeshua933/Voice-agent-platform/actions/runs/50083309383) deployed successfully. Health and sign-in returned 200 and signed-out access to approvals returned 307. The separate [hotel demo](../pilots/README.md#hotel-chain-demonstration) has a draft and no telephone destination. | Real partner sign-in, real owner review and bilingual telephone testing |

## Business Partner access

[Application PR #71](https://github.com/Yeshua933/Voice-agent-platform/pull/71) adds a platform-wide role. The owner enters one individual email per person in [Platform team](https://voice.whitetower.app/console/team) and selects **Business Partner**. Each person requests their own sign-in link. Adding staff grants access across customer businesses, including transcripts. Do not use this role for a customer who should see only one business. Staff two-factor authentication remains open.

| Task | Partner | Platform owner |
|---|---|---|
| Existing customer | In All businesses, choose **Set up business**. Complete all six steps in one tab. Submit on the last step. Knowledge also accepts proposed changes. | Compare the current profile, any shared draft and the proposal. Approval replaces the draft and publishes immediately. |
| New customer | Submit a free pilot with its dedicated AI number and intended owner email. | Confirm number control and recipient. Approval creates a Setup business, assigns the number and owner, then attempts welcome mail. |
| Calls and operations | Read calls, transcripts and reports. Assign, annotate and move follow-ups directly. | Review activity in the [audit log](https://voice.whitetower.app/console/audit). Follow-up history records status, assignee and note presence without copying note text. |
| Activation | Request activation on the Onboarding board when its checks pass. | Complete external sign-off first. Approval rechecks readiness and allows ordinary calls. Carrier forwarding is separate. |

The [approval queue](https://voice.whitetower.app/console/approvals) shows partners their own requests. Only a platform owner can approve or reject. A replacement supersedes a pending request. Changed business data requires a new submission when the reviewed snapshot no longer matches. Removing or changing the partner role revokes open requests. The audit log records before and after values for staff roles, partner follow-ups and approval actions. Older entries retain their original detail.

Local tests covered role restrictions, pilot creation, replaced requests, rejection, revoked access, callback history, wizard isolation and activation. Verify sign-in for each real partner, review the intended business in the console and exercise an approved non-customer change before relying on this in production. No partner accounts were created in the release.

## What the application can do

The original inventory below covers [application revision 26a683d](https://github.com/Yeshua933/Voice-agent-platform/tree/26a683dfd2d07e48339f05bc2b6233cecfb48bb4). The middle column describes local checks unless it names another environment. A simulated call can satisfy the application checklist without exercising a telephone carrier.

### Access and onboarding

| Implemented behavior | Evidence | Still to verify for production |
|---|---|---|
| [First owner](https://github.com/Yeshua933/Voice-agent-platform/pull/66) created once by an operator inside the portal container. A public sign-in link authenticates an account. Only staff records grant console rights. | Legacy email configuration could not create a login. Revoking staff removed console access and preserved business membership. Production bootstrap is complete. | Use a fresh link in a clean browser, check the intended console, sign out and confirm the used link fails. Never repeat bootstrap. |
| [Assisted onboarding](https://github.com/Yeshua933/Voice-agent-platform/pull/67) creates the business, organization, membership, plan, draft and number together. Staff can assign a complimentary pilot. | Forced organization failure rolled back the business and number. Staff creation through simulated go-live passed. | Walk the intended owner through the existing pilot. Confirm the recipient, team and assigned number before sending notices. |
| [Imported business recovery](https://github.com/Yeshua933/Voice-agent-platform/pull/69) separates moving an eligible imported business back to Setup from granting its first verified owner full business access. Both require confirmation and create audit records. | Browser tests checked platform-owner authority and the empty-team restriction. Production recovery on Dec 17 confirmed Setup, one verified founder membership as owner and both audit entries. | Check access in a fresh business session and test ordinary-call refusal on the deployed route. |
| [Setup wizard](https://github.com/Yeshua933/Voice-agent-platform/pull/70) covers details, hours and services, FAQs, greeting, plan and publication. Writes are bound to the selected business. It preserves industry and question links and checks incomplete FAQs and unconfirmed hours. | Staff onboarding, publication and switching businesses with a stale tab passed. | Owner approves every fact and the spoken disclosure. Confirm the next call uses the published version. |
| [Setup call restrictions](https://github.com/Yeshua933/Voice-agent-platform/pull/68) allow one designated caller number for ten minutes using a business-specific hash. Replacement invalidates the previous allowance. Go live requires a verified owner, complete published profile, trial, active or complimentary plan, active number, completed current-version test and teammate or solo confirmation. | Agent and database fixtures exercised setup routing. The browser flow reached Go live with simulated input. | Test expiry, caller ID preservation, republishing and a real completed call. Caller ID is a filter, never proof of identity. Check the transition and audit entry once authorized. |

### Calls and daily work

| Implemented behavior | Evidence | Still to verify for production |
|---|---|---|
| Signed incoming webhook, called-number lookup, duplicate protection, suspension and spend checks, sideband greeting and transcript capture | Fake OpenAI calls, repeat-caller and cost guard tests. One sandbox phone call. | Trace the deployed route through the correct business. Exercise failure cases in isolation using the [technical checks](../pilots/fumifaster/testing.md#technical-checks). |
| Calls inbox, filters, live text stream, reconnect, mobile details and business isolation | Two browser windows received new lines. Reload retained order without duplicates. Cross-business stream access was refused. A 375 px layout was checked. | Watch a controlled call from two devices through the production proxy, reconnect and compare the finished record. |
| Shared knowledge draft, published versions, caller-question topics, sector answer templates and cross-business knowledge insights for staff | A published hours change became current. Answering a gap and publishing resolved it against that version. | Review owner-approved Spanish answers and access to insights. Check that drafts stay private until publication. |
| Per-call usage and cost, tool timeline, restricted tool execution and masked fields | Staff saw live costs while business users saw no dollar amounts in the call stream. The test tool and masking have local coverage. | Reconcile provider usage and both telephone legs for the actual route. Inspect redaction and confirm only approved tools are enabled. |
| Worker scores calls with supporting lines, flags and human ratings. Follow-ups can be assigned, annotated and moved to Done. | Simulated scores appeared without reload, evidence links and ratings worked, and board changes reached a second browser. | Compare reviews with owner judgments, verify retry behavior and complete a real operator handoff. Paid AI review quality is unverified. |
| Transcript disclosure settings and retention cleanup | A local aged-call fixture exercised deletion of text and tool details while preserving accounting data. | Approve retention, verify the deployed cleanup schedule, check restricted logs and confirm recording is disabled across providers. |

### Administration and commercial boundaries

| Implemented behavior | Evidence | Still to verify for production |
|---|---|---|
| Business roles, platform roles, audited staff access, feature controls, suspension, branding and developer tools | Role tests covered assigned-only staff, read-only viewers and support, billing restrictions, last-owner protection, per-business switches and global shutdown. | Review actual memberships, least privilege, audit events and enabled features with designated test accounts. |
| Business interface in Mexican Spanish and US English, English staff console, localized notices, outbox and Resend delivery | Language fallback and outbox checks passed. Stored mail excluded sign-in links. Production delivery was observed for the founder only. | Test invitation, expiry, resend, wrong-recipient prevention and failed delivery with controlled mailboxes. |
| Invite-code registration, one-use verification and trial flow | Simulated registration, reuse and flood checks passed. Production sign-up showed trials unavailable. | Keep onboarding staff-assisted until trial eligibility, mail and billing are verified together. |
| Plans, included minutes, notices, quoted changes, extra-minute limits, holds, corrections, cancellation, margin, signed billing events and Stripe test integration | Fake checkout and console adjustments passed locally. Production uses the fake provider. | Before charging, approve pricing and legal/tax terms, verify provider configuration, reconcile metering, replay events safely and check invoices, cancellation and failed payments. |

**Scope limits.** Follow-ups require a person. The test tool does not save or deliver service requests. Automated bookings, calendar or CRM writes, SMS and WhatsApp delivery have no pilot acceptance. Keep these promises out of the greeting. See the [roadmap](../roadmap/README.md) and [backlog](../BACKLOG.md).

## Test evidence and limits

The Fedora review logs cover several revisions. The initial eight suites passed 104 of 104 tests across agent, portal, worker, billing, context, database, mail and scoring. Later focused runs passed 17 agent, 27 database and 6 mail tests. These overlap the baseline.

Across the review through #69, four selected browser runs passed 6 onboarding and founder cases, 14 billing, console and context cases, 10 calls and language cases and 17 role, navigation and team cases. During #70, eight onboarding and context cases passed, followed by two final checks covering assisted onboarding again and stale-tab isolation. That gives nine distinct targeted cases for the round. Portal type checking also passed. A complete suite rerun on the final deployed image is still unverified.

Use the [browser specs](https://github.com/Yeshua933/Voice-agent-platform/tree/26a683dfd2d07e48339f05bc2b6233cecfb48bb4/apps/portal/e2e) for reproducible cases and the [implementation log](https://github.com/Yeshua933/Voice-agent-platform/blob/26a683dfd2d07e48339f05bc2b6233cecfb48bb4/docs/portal/PROGRESS.md) for earlier smoke checks. Record new telephone results in the [pilot test log](../pilots/fumifaster/testing.md#results), then update the [release checklist](../pilots/fumifaster/go-live.md#first-client-onboarding-checklist).
