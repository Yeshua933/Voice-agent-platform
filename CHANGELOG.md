# Changelog

## 2026-12-18 — Unify questions and comments into a single Comments experience in `/console/docs`

- Removed the separate Question vs. Comment toggle, separate open-questions badge, kind filter pills, and amber/blue badge split from `DocCommentsPanel`, `DocViewer`, and `messages/docs.ts` so every note or question is simply a unified **Comment / Comentario** with a tighter 1-input progressive composer.

## 2026-12-18 — Fix mobile horizontal overflow in `/console/docs` and `/help`

- Fixed mobile horizontal overflow caused by long unbreakable inline `<code>` tokens (e.g. `twilio/us_local_inbound_voice,twilio/us_sip_interface_outbound`) and unconstrained CSS grid tracks on `< lg` viewports (`apps/portal/src/styles.css`, `apps/portal/src/components/docs/doc-viewer.tsx`, `apps/portal/src/routes/_app.tsx`, `packages/context/src/markdown.ts`):
  - Added `overflow-wrap: anywhere; word-break: break-word` to inline `.doc-prose code` and links (resetting `pre code` to scroll cleanly inside `max-width: 100%; overflow-x: auto`).
  - Added explicit `grid-cols-1` (`minmax(0, 1fr)`), `min-w-0`, and `overflow-x-clip` to the docs grid, `<Card>`, Prev/Next pagination cells, and `<main>` shell.
  - Positioned the mobile sticky docs bar at `top-14` so it sticks cleanly below the `h-14` app header instead of tucking under it while scrolling.

## 2026-12-18 — Improved `/console/docs` comments & questions UI and UX

- Upgraded `DocCommentsPanel` (`apps/portal/src/components/docs/doc-comments-panel.tsx`, `routes/_app/console.docs.tsx`, `messages/docs.ts`):
  - Localized author role badges via `layoutMessages.roles` (fixing English-only role labels in Spanish mode) with role-tinted initials avatars and relative timestamps (`Just now`, `5m ago`, `hace 5 min` with full date tooltip).
  - Replaced the always-tall composer with a progressive, mobile-friendly card that expands smoothly on focus (`Ctrl/⌘ + Enter` submit, `Escape` collapse, character counter near limit).
  - Upgraded thread cards with color-coded left accents (amber for open questions, primary for open comments, emerald for resolved), clickable **`§ Section` jump links** that scroll straight to the referenced heading in the document, structured nested reply timelines with mini avatars, multi-line auto-focused reply composers, optional Question/Comment filter pills, pulsing loading skeletons, an "All caught up" empty state linking to resolved threads, and a dedicated mobile-friendly action footer with **2-step inline Delete confirmation**.

## 2026-12-18 — Mobile-first `/console/docs` & `/help` with `docs-hub` structure parity in `@vap/docs-portal`

- Extended `@vap/docs-portal` (`packages/docs-portal/src/types.ts`, `tree.ts`, `server.ts`) and `@vap/context` (`extractDocHeadingAnchors`) with `baseId`, `subfolders`, `isFolderIndex`, `readingMinutes`, H2/H3 anchor `headings`, and reusable tree/Core Spine/breadcrumb/Prev-Next helpers so every app using `@vap/docs-portal` shares the same structure.
- Redesigned `DocViewer` (`apps/portal/src/components/docs/doc-viewer.tsx`, `messages/docs.ts`) **mobile-first**:
  - On mobile (`< lg`), the document opens immediately above the fold with zero wall of filters above it, paired with a compact sticky **Documents + Filters** trigger bar that opens a slide-over navigation & filters drawer (auto-closing on selection) and a 1-line collapsible **On this page** TOC (`< xl`).
  - On desktop (`>= lg`), replaced the permanently expanded filter chip wall with a compact **Search + Filters popover** (Language `EN/ES/All`, multi-select Domains, and **Open feedback** filter), pinned **Core Spine** pills (`Start`, `Active`, `Roadmap`, `Backlog`, `Changelog`), **folded domain index headings**, collapsible **nested subfolder tree** with leaf-collapsing README-only folders, collapsible sidebar rail (`[` shortcut), clickable **breadcrumbs**, **reading time**, sticky right-side **On this page** TOC (`xl+`), and **Prev / Next** document pagination — preserving doc comments and open-feedback badges.
- Added unit tests in `packages/context/test/markdown.test.ts` and `apps/portal/test/docs.test.ts`.

## 2026-12-18 — Balanced 50/50 co-founder role labels, simplified launch investment docs, and Export HTML fix

- Updated visible portal role labels (`apps/portal/src/lib/access.ts`, `messages/layout.ts`, `messages/wizard.ts`, `messages/console.ts`, `messages/assistant.ts`, `routes/_app/console.new.tsx`) so `platform_owner` displays as **Technical admin** / **Admin técnico** and `partner` displays as **Co-founder / Partner** / **Cofundador / Socio**, with **technical review** / **revisión técnica** wording (internal DB role keys unchanged).
- Synced updated bilingual Vault docs into `docs/project/`: simplified 3-item remaining launch investment (`startup-investment-and-server-costs.{md,es.md}`) and balanced 50/50 co-founder wording across `README`, `business/`, `product/`, `design/`, `operations/`, and `legal/`.
- Fixed **Export HTML** reliability across Firefox, Safari, and Chrome (`doc-viewer.tsx`, `packages/context/src/markdown.ts`) by attaching the temporary download link to `document.body`, deferring `URL.revokeObjectURL`, prepending a UTF-8 BOM, rewriting root-relative doc links to absolute origin URLs, and improving dark-mode/print contrast.

## 2026-12-18 — Reusable `@vap/docs-portal` package with declarative app customization

- Extracted the reusable, app-agnostic `@vap/docs-portal` workspace package (`packages/docs-portal`) with two entry points: browser-safe `@vap/docs-portal` (declarative `DocsPortalUiConfig`, `DocsPortalFeatures`, `DocCommentsAdapter`, `canonicalDocKey`, `extractDocHeadings`, `filterDocs`, `countDocsByCategory`, `toWireDoc`) and Node `@vap/docs-portal/server` (`createDocsCatalog`, `createHelpCenter`, `computeDocSourceHash`, `walkMarkdown` with process-level caching, bilingual link rewriting, stale hash detection, and pluggable RBAC).
- Centralized Voice Agent Platform's docs customization in `apps/portal/src/config/docs-portal.config.ts` (startup domain order, private exclusions, `platform_owner` vs `partner` vs `developer` visibility rules, and console vs. customer help feature toggles), backed by `createPostgresDocCommentsAdapter` in `apps/portal/src/server/doc-comments.ts`.
- Wired `DocViewer`, `/console/docs`, and `/help` to honor `DocsPortalUiConfig` (`categories`, `defaultCollapsed`, and per-feature flags) and added unit tests in `packages/docs-portal/test/docs-portal.test.ts` plus `Dockerfile` and `package-lock.json` workspace support.

## 2026-12-18 — Threaded comments, open questions, and resolution workflow in `/console/docs`

- Added Postgres migration `0033_doc_comments.sql` and Drizzle tables (`doc_comments`, `doc_comment_replies`) with `vap_admin` grants to store threaded comments and questions keyed by canonical logical `doc_key` so English and Spanish document pairs share one discussion.
- Added RBAC-guarded server functions (`getDocComments`, `createDocCommentFn`, `replyToDocCommentFn`, `setDocCommentStatusFn`, `deleteDocCommentFn`) and open-feedback counts in `getConsoleDocsBundle` (`apps/portal/src/server/doc-comments.ts`, `apps/portal/src/server/fns.ts`), enforcing console doc visibility on every read and write.
- Added the bilingual (`en-US` / `es-MX`) `DocCommentsPanel` (`apps/portal/src/components/docs/doc-comments-panel.tsx`) in `/console/docs` with Question vs. Comment composer, automatic H2/H3 section picker, Open/Resolved/All tabs, nested replies, Resolve with optional resolution note, Reopen, Delete (author or platform owner), per-doc sidebar open-feedback badges, a 1-click **Open feedback** sidebar filter chip, and a header **Discussion** jump button.
- Added unit and database tests in `apps/portal/test/doc-comments.test.ts` and `packages/db/test/doc-comments.test.ts`.

## 2026-12-18 — Optimize `/console/docs` and `/help` performance and remove redundant language CTA

- Added process-level in-memory caching in `apps/portal/src/server/docs.ts` (immutable per production deploy, 3s TTL in dev) for the scanned catalog, raw Markdown, SHA-256 translation hashes, role-filtered lists, and rendered docs — speeding up warm catalog reads ~1,050× (`41ms` → `0.04ms`) and warm doc reads ~280× (`3.9ms` → `0.01ms`).
- Extracted `wrapStandaloneHtml` in `packages/context/src/markdown.ts` so `markdownToHtml` runs once instead of twice, and stripped duplicate `standaloneHtml` from doc network responses (`toWireDoc`, ~42% smaller JSON payload), building standalone export HTML lazily on the client only when **Export HTML** is clicked.
- Added lightweight `requireConsoleDocAccess()` auth (2 queries instead of loading all tenants, feature switches, and branding chrome on every doc click) plus single-round-trip `getConsoleDocsBundle` and `getHelpDocsBundle` loaders to eliminate the list → detail initial waterfall.
- Added 15-minute React Query `staleTime`, `keepPreviousData` (no blank loading flashes when switching docs), and hover/focus prefetching in `DocViewer`, and removed the redundant `Leer en español` / `Read in English` header CTA button.

## 2026-12-18 — Agent-first screen-aware AI assistant (owner default-on, client opt-in)

- Extracted a reusable, app-agnostic `@vap/agent-ui` workspace package (`packages/agent-ui`) defining Agent-First UI Protocol v1.0 (`ScreenContextSnapshot`, `compactScreenContext`, `resolveStandardAssistantAccess`, pluggable `TokenBudgetStore`, and generic OpenAI-compatible low-token `runAgentTurn` engine) so future agent-first apps can reuse the exact same contract.
- Added the `ai_assistant` feature switch (migration `0032_ai_assistant_feature.sql`, `default_enabled = false`, `killable = true`) so client businesses have the assistant **off by default** and can be opted in individually from `Console → Features`, while `platform_owner` has it **enabled by default** across Admin Console and Business views.
- Built an agent-first **Screen Context Registry** (`apps/portal/src/lib/assistant-types.ts`, `screen-catalog.ts`, `assistant-context.tsx`) that serializes the active route, UI layout type, visible sections/widgets, preset, active filters, selected entity, and live summaries into a strictly bounded compact JSON manifest (max 1,800 chars, no raw DOM scraping), wired into `/dashboard`, `/follow-ups`, `/console/features`, `/console/businesses`, and `/console/docs` with automatic metadata for every route.
- Built a low-token OpenAI-compatible assistant engine (`apps/portal/src/server/assistant.ts`, `assistant-tools.ts`, `fns.ts`) defaulting to `gpt-4.1-nano` (`ASSISTANT_MODEL` / `ASSISTANT_API_BASE` configurable for any OpenAI-compatible or local server, plus a zero-token deterministic local fallback), with a 6-message history window, `ASSISTANT_MAX_OUTPUT_TOKENS` cap (380), daily token cap (`ASSISTANT_DAILY_TOKEN_CAP`), role-filtered on-demand read tools (`get_screen_data`, `search_docs`, `navigate_to`), and confirmation-gated write proposals (`propose_dashboard_layout`, `propose_add_faq_draft`, `propose_update_follow_up`, `propose_toggle_feature`).
- Added a collapsible bilingual (`en-US` / `es-MX`) right-side assistant drawer (`apps/portal/src/components/assistant/assistant-drawer.tsx`, `messages/assistant.ts`) accessible from the header button and `Ctrl + .` shortcut, showing the live screen/layout pill, expandable compact JSON inspector, screen-specific quick prompts, one-click navigation buttons, Apply/Dismiss confirmation cards, and per-turn token telemetry.
- Added unit tests in `apps/portal/test/assistant.test.ts` and `packages/db/test/features.test.ts` covering owner/client/partner access gating, screen context size bounds, role-filtered tools, low-token config, and local copilot confirmation proposals.

## 2026-12-18 — Docs translation layer, 16 remaining Spanish docs, and `/console/docs` locale/fallback UX

- Added `npm run docs:translate` (`scripts/translate-docs.mjs`) inside this repository using the same 8-char SHA-256 `source_hash` frontmatter contract as `docs-hub`, supporting `--check`, `--domains`, `--scope all|vault|repo`, `--file`, and incremental Gemini Flash / OpenAI translation.
- Added the 12 remaining canonical Spanish Vault docs (`financials/*` and `technical/*`, synced into `docs/project/`) plus 4 native Spanish repo docs (`docs/demos/README.es.md`, `docs/costs.es.md`, `docs/deploy.es.md`, `docs/local-test-setup.es.md`), bringing `npm run docs:translate -- --check` to 35/35 Fresh.
- Upgraded `/console/docs` (`apps/portal/src/server/docs.ts`, `lib/docs-filter.ts`, `components/docs/doc-viewer.tsx`, `routes/_app/console.docs.tsx`, `messages/docs.ts`) to default to the user's active UI locale (`es-MX` → Spanish, `en-US` → English), keep untranslated English-only docs visible in Spanish mode with a `Solo EN` / `EN only` badge and notice instead of hiding them, detect stale `source_hash` translations server-side with an amber warning badge, and extract Spanish `**En una línea:**` excerpts.

## 2026-12-17 — Multi-select domain filters in `/console/docs`

- Added multi-select domain filter chips (`All domains` + each visible domain with live counts) under the language filter in `/console/docs` (`apps/portal/src/components/docs/doc-viewer.tsx`, `apps/portal/src/lib/docs-filter.ts`, `apps/portal/src/messages/docs.ts`), combinable with search text and the `EN / ES / All` language filter plus a one-click **Clear filters** action.

## 2026-12-17 — Admin Console Spanish/English support and `/console/docs` language filter

- Added full English (`en-US`) and Mexican Spanish (`es-MX`) support across the Admin Console navigation, breadcrumbs, notifications, `admin.ts`, `console.ts`, `layout.ts`, and `docs.ts`, enforced by `apps/portal/test/i18n.test.ts`.
- Added a 1-click **EN | ES** language switcher to the top header bar (alongside the Account menu language selector) so owners and partners can switch languages anywhere in the portal or Admin Console.
- Added document language detection (`en` / `es`) and a segmented **English / Spanish / All** filter right below the `/console/docs` search box (defaulting to **English** so Spanish `.es.md` duplicates stay filtered out of document search unless explicitly selected).

## 2026-12-17 — In-app documentation refresh, Dashboard/password Help guides, and `/console/docs` UX

- Refreshed repository `README.md`, `docs/deploy.md`, and `docs/portal/PROGRESS.md` to reflect production Lightsail deployment (`voice.whitetower.app`), email + password sign-in, `/dashboard`, `/console/docs`, `/help`, `load-demo-draft`, and the new Vault domain paths.
- Added bilingual Customer Help Center guides (`docs/help/05-dashboard-and-account.en.md` and `.es.md`) explaining password setup/reset and Dashboard customization.
- Upgraded `/console/docs` (`apps/portal/src/server/docs.ts`, `doc-viewer.tsx`, `messages/docs.ts`) so `project/README.md` opens first by default, domain `README.md` files sort first in every group, `CHANGELOG.md` is included for platform owners/developers, and the sidebar features collapsible domain sections with counts plus category and source badges.

## 2026-12-17 — Startup domain documentation layout and folder-based `/console/docs` categories

- Reorganized synced project documentation (`docs/project/`) to match the Vault Startup Project Layout (`business/`, `product/`, `design/`, `marketing/`, `operations/`, `legal/`, `financials/`, `technical/`) with root `README.md`, `ACTIVE.md`, `ROADMAP.md`, and `BACKLOG.md`.
- Updated `scripts/sync-vault-docs.mjs` to exclude the entire Vault `private/` folder automatically so founder-only governance notes never enter the app repo.
- Updated `/console/docs` categories and server-side RBAC classification (`apps/portal/src/server/docs.ts`, `doc-viewer.tsx`, `messages/docs.ts`) to map 1-to-1 to the new domain folders.

## 2026-12-17 — Three-way documentation sync, repository `AGENTS.md`, and partner doc hygiene

- Added root `AGENTS.md` codifying the three-way documentation sync rule across Vault (`SyncedProjects/voice-agent-platform/`), this repository (`docs/project/` via `npm run docs:sync`), and the live portal (`/console/docs` and `/help`), along with git worktree safety and partner visibility boundaries.
- Excluded founder-private governance notes (`business/platform-licensing-and-ventures.md` and `business/us-wellness-growth-venture.md`) from `scripts/sync-vault-docs.mjs` so they never sync into `docs/project/` or appear in the live portal.
- Re-synced `docs/project/` from Vault so partner-facing docs reflect the current Mexico operating team (Yeshua + brother + brother's wife) with all parked venture/partner references removed.

## 2026-12-17 — Production email + password sign-in and password setup flow

- Enabled Better Auth email + password sign-in in production (for invited/provisioned accounts; public self-signup stays disabled unless enabled via `/sign-up`).
- Added the `password_reset` Resend email template (Mexican Spanish and English), inline **Set or forgot password?** flow on `/sign-in`, public `/reset-password` page (auto-verifying invited users when they set their password via email link), and an in-app **Set or change password** dialog in the Account menu (`setMyPassword`).
- Kept magic-link sign-in available on `/sign-in` as a backup option.

## 2026-12-17 — In-app Markdown/HTML documentation hub and customer Help Center

- Added a zero-dependency, XSS-safe Markdown-to-HTML engine (`packages/context/src/markdown.ts`) supporting headings, GFM tables, checklists, code blocks, relative doc links, and standalone HTML export.
- Added **Help & guides** (`/help`) for customers with bilingual Mexican Spanish and English Markdown guides (`docs/help/`), strictly isolated from internal documentation.
- Added **Console → Documentation** (`/console/docs`) for platform owners, admins, and partners with role-based visibility (platform owners see all synced Vault + repo docs; partners see commercial, branding, demo, and pilot docs without raw platform costs or private governance notes).
- Added instant **HTML ↔ Markdown** view toggling, **Copy Markdown**, **Export HTML**, and **Print**, plus `npm run docs:sync` (`scripts/sync-vault-docs.mjs`) to sync all 24 Vault project Markdown files into `docs/project/`.

## 2026-12-17 — Configurable client dashboard and Hoteles Brisa Nopal demo dashboard

- Added `/dashboard` (`Dashboard` / `Inicio`) with onboarding notifications (progress notice + Getting Started checklist while in Setup), key live KPIs, recent calls, open follow-ups, unanswered questions, minutes usage (never showing platform USD costs), agent readiness status, and optional pinned highlights.
- Stored per-business layout in `tenants.dashboard_config` (migration `0031_dashboard_config.sql`) with industry presets (`Standard`, `Hotel / Hospitality`, `Home services`) and a Customize dialog for owners/admins to toggle, reorder, and edit pinned highlights.
- Configured a tailored hotel demo dashboard for `Hoteles Brisa Nopal` (`brisa-nopal-demo`) both as its default and inside `docs/demos/brisa-nopal.json` (loaded automatically by `load-demo-draft`).

## 2026-12-17 — Hotel client demo context, draft loader and inactive-number reassignment

- Expanded `docs/demos/brisa-nopal.json` and `docs/demos/README.md` with hotel client demo FAQs covering reference rates (MXN/USD), availability and reservation boundaries, pools/beach/day pass, breakfast/room service, check-in/late check-out, cancellation, parking, pets, groups/CFDI and US demo line (`+1 689 588 1826`) setup.
- Added operator CLI `load-demo-draft <tenant-id> <profile.json>` to update a business's draft from a JSON demo profile without auto-publishing, with an audit log entry.
- Allowed platform owners to reassign a phone number in Console → Businesses once it has been turned off on its previous business, recording before/after values in `admin_audit`.

## 2026-12-17 — English on request

- Spanish-first agents can switch to English on request. The option is off by default in Setup and Knowledge. Bilingual calls omit the single-language transcription hint. Added a fictional hotel chain walkthrough for private presentations.

## 2026-12-17 — Business Partner and owner approvals

- Partners can review customer calls, manage follow-ups and prepare pilot onboarding and knowledge changes across businesses. Platform owners review pilot creation, publication and activation in Console → Approvals. Partner submissions remain separate from shared drafts and live routing.
- Added before and after values for staff access, partner follow-ups and reviewed changes. Changing or removing partner access revokes outstanding requests. The setup wizard distinguishes the public business line from the AI destination in English and Mexican Spanish.

## 2026-12-17 — Keep setup changes with the selected business

- Switching businesses reloads the wizard. The server rejects stale setup, publishing and go-live actions from a different business. Wizard saves preserve industry and caller-question links. The wizard flags incomplete questions and unconfirmed pilot hours before publishing.

## 2026-12-16 — Recover an empty business

- Platform owners can move an imported live business with no calls back to setup after confirmation. They can assign a verified portal account as the first owner from Users and roles when a business has no members. The console asks for confirmation and records the assignment in the audit log. Existing teams are unchanged.

## 2026-12-16 — Call routing during setup

- Setup businesses accept only the designated test caller for ten minutes. Enter the calling phone in Getting started after verifying the owner, plan, published knowledge, disclosure and active number. Go live requires an ended call on the current published version. Repeated clicks create one audit entry.

## 2026-12-16 — Onboarding reliability

- Business setup, owner membership and signup verification now commit together. Signup requires a usable trial, and staff can still assign Piloto. Sign-in and signup report email delivery failures. Stored production emails omit authentication links.

## Unreleased — 2026-12-16 (first platform owner)

- Run the one-time `bootstrap-owner` command on the server to create the first platform owner. Sign-in now reads roles only from `platform_staff`. Existing staff keep their roles and `PLATFORM_ADMIN_EMAILS` no longer grants or restores access. Failed email links explain how to retry or create a business account.

## Unreleased — 2026-12-17 (email through Resend)

- `MAIL_PROVIDER=resend` sends every email through Resend's HTTP API after it is kept in the outbox, and records `sent` (with Resend's id) or `failed` (with the error). Needs `RESEND_API_KEY` and `MAIL_FROM`. The kept copy of a sign-in email still hides the link in production. `outbox` stays the default.

## Unreleased — 2026-12-16 (production deploy files)

- Deploy: one Docker image for the agent, portal and scoring worker, a production compose file for the shared Lightsail host behind Traefik at `voice.whitetower.app` (Postgres internal only, migrations as a one-shot step, memory limits), a deploy script and a GitHub Actions workflow that builds to GHCR and deploys from a self-hosted runner once `DEPLOY_ENABLED` is set. See `docs/deploy.md`. Not deployed yet.

## Unreleased — 2026-12-03 (portal I19, test batch)

- Billing B14: test batch. `npm run verify` now also checks the cost guard in the agent, the minute and limit rules, held days, notices and alerts sent once, plan features, the language order, onboarding and go-live, every subscription step with a fake Stripe (no charge without a confirmed amount, nothing past the limit, trials that end without a charge), price-change notice, emails in both languages, complete Spanish catalogues, and browser tests for billing, onboarding, sign-up and languages.

- Billing B13: self-serve sign-up. A business can create its own account at /sign-up with an invite code from a partner (or openly, when staff turn it on): it confirms its email, lands in the setup wizard signed in, and starts a free trial with no card. One account per email and one trial per company domain and phone number, with limits on repeated attempts. Dates in Spanish now render the same on the server and in the browser.

- Billing B12: phone setup and go-live. Staff assign a business's number in the console (numbers are still bought by hand). The business sees its agent's number with call-forwarding codes for Mexican mobile lines, and the checklist ticks the test call only when a call reaches that number. When every check passes, the owner (or staff) presses Go live; until then the button stays off and lists what is missing.

- Billing B11: onboarding wizard. A new business sets up its agent in six guided steps (business details, hours and services, common questions, greeting with the privacy notice, plan, review and publish), in its language, with a preview of what callers will hear. It saves as it goes and resumes where it stopped; the Getting started checklist links to it. A website and address are now optional, and the agent no longer mentions empty details.

- Billing B10: onboarding foundation. A new business gets a Getting started checklist on its Calls page (sign in, Knowledge with hours and services, privacy notice, plan, phone number, a test call, a teammate) that ticks itself from the business's data. Adding a business in the console now picks its plan and starts onboarding, and a new console Onboarding page shows every business's stage and which ones are stuck.

- Billing B9: Spanish. Every business screen, sign-in and the emails come in Mexican Spanish or English. Each person can pick their language in the account menu; otherwise the business's language (Settings → Business, with its country) applies, then the platform's default for the country (Mexico → Spanish, set in the console's new Languages page), then the browser's. Dates and numbers follow the language. The admin console stays in English.

- Billing B7: subscription lifecycle. Free trials take no card and never turn into a charge on their own: owners get reminders 7 days and 1 day before, and confirm a plan with a card to keep the agent answering. A failed payment gives a 7-day grace period, then calls pause until the business pays (paying brings them back at once); 30 more days unpaid cancel the plan. Plan price changes reach existing businesses only after 30 days' notice. Banners tell the business what is coming, and the console has a Billing dashboard with monthly recurring revenue and who needs attention.

- Billing B8: transactional email. Team invites, sign-in links, welcome, usage warnings, the extra-minutes limit, held days, receipts and failed payments now produce emails in the business's language (Spanish for Mexico, English elsewhere), each saying why it was sent, and platform owners get cost alerts by email. No email provider is chosen yet (gate G4), so emails are kept in the console's new Outbox page and nothing is sent.

- Billing B6: extra minutes are charged at the end of the month, never past the owner's limit; at the limit calls keep being answered and nothing more is charged. A day with unusual usage is held, not charged, until staff release or waive it, and the owner is told. Invoices show the plan and an extra-minutes line. In the console, each business has a Billing tab (our minutes against what was reported and billed, held days, and credits, refunds and one-time discounts with a reason), and a new Margin page compares revenue with call costs.

- Billing B5: Settings → Billing for owners. See your plan, the next bill so far, minutes used and invoices; set a monthly limit on extra minutes (down to zero); change plan only after seeing the exact amount today and from next month ("Confirm and pay MXN …"); upgrades charge the difference now, downgrades wait for the end of the paid month, a trial is never charged; manage the card on Stripe's page; cancel at the end of the month with no fee, or undo it.

- Billing B4: Stripe test mode, ready for keys. Plans that can be sold are copied to the billing provider as a product and monthly price (a new price when the plan's price changes; subscribed businesses keep theirs), one meter for extra minutes, and checkout uses the synced price. Console → Plans has a Billing provider card to check the keys and webhook and to sync plans. Without Stripe keys everything runs against the local fake.

- Billing B3: billing layer. A local fake Stripe for development and tests (`npm run billing:fake`), checkout and billing-portal sessions through Stripe's own SDK, and a signed webhook endpoint that keeps each business's subscription in step: trial, active, payment failed, recovered, canceled. Every event is logged and applied once; a replayed or out-of-date event changes nothing. Placeholder plans cannot be bought, a trial never charges extra minutes, and live Stripe keys are refused until the owner clears gate G2.

- Billing B2: usage in minutes. A Usage page for each business (minutes used of included, extra minutes, by day; no money), notices in the portal at 80% and 100% of included minutes and 80% of the extra-minutes limit, raised once per period. Only calls that ended normally count, each rounded up to the started minute.

- Billing B1: plans as data (MXN with tax, included minutes, price per extra minute, features per plan) with a Plans page in the console. A business's plan now decides its features, after the kill switch and its own setting; each business keeps a copy of its price. Existing businesses are on the free Piloto plan; Básico and Profesional have placeholder prices marked not for sale.

- Billing B0: cost guard. A daily and monthly platform budget with alerts (in the console's Cost guard page and the bell), an optional stop on new calls at the budget, a 15-minute call limit (the agent says goodbye and hangs up), a limit on repeated calls from one number, a per-business monthly cost alert, and a checklist for the limits set at OpenAI, Twilio and Stripe.

- Portal P12: test batch for the platform UI loop. `npm run verify` now runs 107 tests (was 62): role and colour rules, feature switches and suspension in the database, and browser tests for every role's page access, the shell, the console and branding. Staff can now open the calls assigned to them (the page guard was stricter than the server).

- Portal P11: per-business logo and accent colour (Settings → Branding, when the platform switches branding on; unreadable colours are refused), a banner for suspended businesses, a new sign-in page, and a phone, dark-mode and keyboard polish pass with a skip-to-content link.

- Portal P10: developer tools in the console: the scoring queue with retry, one call's live-update timeline, the configuration with secrets masked, and replaying a fake call through a private agent (development only).

- First call's Twilio charge checked: the SIP leg to OpenAI cost $0.004, as estimated; the incoming leg shows $0.00 so far (estimate $0.0085), left open in docs/costs.md.

- Phone cost estimate fixed for the TwiML Bin route: one cost line per billed Twilio leg (call into the local number $0.0085/min plus the SIP leg to OpenAI $0.0040/min), replacing the Elastic SIP trunk rate ($0.0034/min). `PHONE_RATE_SKU` now takes a comma-separated list. The first live call's OpenAI cost matched OpenAI's usage page exactly (2,148 tokens); see docs/costs.md.

- Portal P9: console pages for the feature catalog with a platform-wide kill switch, the roles and permissions grid, the platform team (add, change, remove staff), and a filterable audit log.

- First live phone call passed end to end (gate H1, call part). The agent no longer repeats "Soy el asistente virtual" in every answer; it introduces itself in the greeting and says it is a virtual assistant when asked. The phone test setup guide now starts the current code, not the prototype checkout.

- Portal P8: the admin console moves to /console with its own sidebar and a page per business: overview, feature switches with a reason, users, usage and cost, audit log, and suspend/unsuspend (calls to a suspended business are refused).

- Portal P7: business settings for owners and admins: Team (add people by email with a role, change roles, remove), Business (name and time zone), Phone numbers and Tools.

- Portal P6: Follow-ups gets a list view next to the board and an assignee filter; the context editor is now Knowledge, with sections as cards, a draft/publish bar and a side column with the preview, changes and version history.

- Portal P5: the calls list is a full-width table with views (All, Live now, Today, Needs follow-up, Low score), your own saved views, filter chips and a columns menu; a call opens as its own page with Transcript, Score, Tools, Cost and Activity tabs and a details panel.

- Portal P4: feature switches per business with a platform-wide kill switch. Follow-ups, unanswered questions, scoring (also skipped by the worker) and the test tool can be turned off per business; navigation, pages and server functions follow the switch.

- Portal P3: roles and permissions. Business roles Owner, Admin, Manager, Staff and Viewer; platform roles Platform owner, Developer, Support and Billing in a new `platform_staff` table (PLATFORM_ADMIN_EMAILS now only bootstraps the first owner). Every server function checks a named permission; Staff see only follow-ups assigned to them; viewing a business as platform staff is read-only. `npm run db:seed-roles` adds one test user per role.

- Portal P2: sidebar navigation grouped by Work, Agent, Setup and Platform, a business switcher, breadcrumbs, Ctrl+K search for pages and calls, and an account menu with a light/dark/system theme choice.

- Portal P1: neutral theme (light and dark, blue accent, Inter) and Radix-based base components: dialog, sheet, menu, tooltip, tabs, switch, checkbox, command palette, toasts.

- Portal browser tests with Playwright 1.65.1 on the installed Google Chrome (no browser download): sign-in redirect, business isolation, filters in the URL, refused cross-business stream, live lines in two browsers within 2 s, reload mid-call without gaps, phone layout, admin-only live cost, score without reload with evidence and rating, follow-up board across two browsers without transcript text, publishing new hours, the gaps loop, the admin overview with its audit log, and 404 on every admin page for owners.
- A second portal dev server (port 3310) runs the tests against the test database; `npm run verify` now runs 62 tests.

## Unreleased — 2026-12-03 (portal I18, test batch)

- Agent and job tests: scoring rules (price formats, FAQ prices, phone/hours numbers, appointments, speed, weights, cap, tool errors, fake reviewer), prompt and greeting invariants, argument masking, one NOTIFY per line, failed-accept retry on the same call row, the abandoned-call sweeper, the scoring worker on a test database (score, topic, summary, gaps, follow-up flag, owner choices kept, re-runs, skips, single-claimer queue) and retention (expired-only purge, kept costs and scores, per-business period, idempotent).
- The fake OpenAI server can fail an accept (`acceptStatus`), to test the retry path.
- `npm run verify` now runs 49 tests across five workspaces.

## Unreleased — 2026-12-03 (portal I2, test batch)

- `packages/fake-realtime`: a fake OpenAI Realtime (accept/reject endpoints and sideband WebSocket) that replays fixture files, records what the agent sends, and picks a fixture per call; plus a signed-webhook helper. Fixtures: `qa`, `tool-call`, `hangup-mid-answer`; event names checked against the openai SDK v6 types on 2026-12-03.
- `apps/agent/test/call-replay.test.ts`: whole calls through the real agent (child process) into a fresh test database: lines in order, cost $0.017180, call events, scoring queued, duplicate webhook, unknown number, tool log with masked arguments and refusal, hang-up mid-answer, and no transcript text in the agent's logs.
- The `fake-openai` and `webhook:test` scripts now use the package (`FAKE_OPENAI_FIXTURE` picks the fixture).

## Unreleased — 2026-12-03 (portal I17)

- Retention: each business keeps call content for `tenants.retention_days` (default 90). The worker (at start-up and every 6 hours, or `npm run retention -w apps/worker`) deletes transcript lines, tool inputs and results, open unanswered questions, summaries, callback notes and score reasons of older calls, and marks them `content_purged_at`. Costs, score numbers, ratings, status and topic are kept.
- Greeting disclosure: an optional "Privacy notice in the greeting" in the context editor, said right after "Soy el asistente virtual". Empty keeps the greeting unchanged. The wording is for the owner to approve with the privacy notice (gate H2).
- Checked: no transcript text or unmasked caller number in the agent or worker logs for a full fake call with a tool call.

## Unreleased — 2026-12-03 (portal I16)

- Tool call framework: a shared tool catalog (`packages/context`, only a harmless `test_lookup` today), tools turned on per context version in the editor, declared to OpenAI on accept, run by the agent, and answered with `function_call_output` + `response.create`.
- Every tool call is logged in `tool_calls` (masked arguments: phone digits keep the last 4, emails keep the domain; status, duration, short result) and shown live in the transcript between the bubbles. A tool not turned on for the call's context version is refused and logged as an error.
- The fake OpenAI helper has a tool scenario (`FAKE_OPENAI_SCENARIO=tool`).

## Unreleased — 2026-12-03 (portal I15)

- Gaps panel in the context editor: questions the agent could not answer, grouped and counted, each linked to its calls. "Answer it" adds the question to a new FAQs section; publishing marks those questions resolved by that version.
- Business profile: optional FAQs (question + answer). The agent's instructions gain a "Preguntas frecuentes" block only when a business has answered FAQs; profiles without FAQs produce exactly the same instructions as before.
- Scoring: a price the agent says is "invented" only if it is not in one of the owner's FAQ answers (numbers in the phone or hours do not count).

## Unreleased — 2026-12-03 (portal I14)

- Platform admin overview (`/admin/tenants`): every business with live calls, today's calls, minutes and cost (business time zone), cost per call, 30-day average score, open follow-ups, context status and numbers.
- "View as admin": admins see every business without being a member; a banner shows while viewing, and every view and every call opened is written to the new `admin_audit` log. The interim admin memberships from I10 are removed.
- `/admin/rates` (price table with history; adding a price ends the previous one on its date), `/admin/health` (agent up/down, stuck calls, scoring queue, recent errors), `/admin/new` (add a business: tenant, number, draft context, owner account).
- Everyone else gets "not found" (HTTP 404) on every `/admin` page, and the admin server functions refuse them.

## Unreleased — 2026-12-03 (portal I13)

- Follow-up board (Option B) at `/follow-ups`: To call back, In progress, Done this week (oldest first); cards with masked caller, score, topic, age and assignee; drag and drop plus Start / Done / Back buttons; a drawer with the reason, summary, weakest criterion, assignee, callback note, earlier calls from the same last 4 digits and "Open call →". Stacks into one list on a phone. Owners edit; viewers read.
- The inbox's only follow-up action is "Send to follow-ups"; once on the board, the inbox shows the status and "Open in follow-ups →". The board never shows transcript text.
- The scoring worker puts a call on the board when it finds a hard-fail flag or a question the agent could not answer (only if the call is not on the board yet).
- Fix: score badges on inbox list cards (I12) never showed: the score subquery compared the wrong table's ID. Same fix for the board.

## Unreleased — 2026-12-03 (portal I12)

- Score in the inbox: overall score (badge in the call header and on list cards), hard-fail flags, and each criterion with its 1–5 rating, reason and evidence links that scroll to and highlight the transcript line.
- Owners rate a call Agree / Disagree with a note (saved per user and call) to check the AI score.
- Platform admins see a small bar chart of the cost of each agent turn.
- Scores appear without a reload: the per-call stream now signals new scores.

## Unreleased — 2026-12-03 (portal I11)

- After-call scoring: `packages/scoring` (rubric v1 with weights, code checks, fake and OpenAI reviewers behind one interface, Zod-checked review output) and `apps/worker` (queue claimed with `FOR UPDATE SKIP LOCKED`, LISTEN wake-up, retries).
- The agent queues a scoring job when a call ends. Each score is saved once per call and rubric version, with the model and review cost; the worker also writes the topic, summary and unanswered questions and notifies the portal.
- Hard-fail cap: an invented price or a promised appointment caps the score at 40.

## Unreleased — 2026-12-03 (portal I10)

- Live call cost in the inbox for platform admins only (gate D3): running total in the call header and on list cards, the cost of each transcript line, and a breakdown by part (agent turns, caller speech-to-text, phone line marked estimated) in the details.
- Platform admins come from `PLATFORM_ADMIN_EMAILS`; development falls back to a seeded `admin@platform.test`. Business users never receive cost data from the server.
- The per-call stream now also signals cost changes, so the open call's total rises after each turn whichever business is active.

## Unreleased — 2026-12-03 (portal I9)

- Business context editor at `/context`: TanStack Form with Zod checks for profile, hours, services and sectors; save draft, publish, discard, restore an old version as a new draft; who published and when.
- Live preview of the exact instructions (built by the shared `buildInstructions`), an approximate token count, and a line diff against the live version.
- Owners edit and publish; viewers read only. The agent uses the newly published version from its next call; calls in progress keep theirs.

## Unreleased — 2026-12-03 (portal: local password sign-in)

- Development-only email + password sign-in for the seeded owners (`SEED_OWNER_PASSWORD` in `.env`, applied by `db:reset` or `npm run db:set-password -- <email>`). Off in production builds; sign-up stays disabled.

## Unreleased — 2026-12-03 (portal I8)

- Calls inbox (Option A) at `/calls`: list pane (Live / Today / All, filters on All), live transcript pane with auto-scroll and "Jump to latest", and a details pane (status, caller, number called, live duration, context version, topic, summary, outcome, follow-up, events). On a phone: list → transcript → details sheet.
- `/api/live`: business-wide event stream so lists and details refresh when any call changes.
- The agent now notifies when a call is first recorded (ringing), not only when it goes live.

## Unreleased — 2026-12-03 (portal I7)

- Portal shell: navigation (Calls, Follow-ups, Context, Team), business switcher (Better Auth active organization), Owner/Viewer role badge, sign-in page.
- `/calls`: call history for the active business with TanStack Query and Table; filters for status, date range (business time zone) and topic or last digits, kept in the URL; phone layout hides duration and topic.
- Tailwind CSS 4 with locally written shadcn/ui-style components; visible text in one messages file per screen (gate D2).
- Fixes found in the smoke check: numeric searches (last digits) were dropped from the URL; the default business now prefers one the user owns.

## Unreleased — 2026-12-03 (portal I6)

- Add `apps/portal`: TanStack Start 1.169 (React 19, Vite 8) running as a long-lived Node server (`server.mjs` with srvx in production).
- Sign-in with Better Auth email magic links (link printed to the console in development) and organizations; organization ID = tenant ID. Seeded owners `owner@fumifaster.test` and `owner@demo.test`.
- Server-Sent Events route `/api/calls/$callId/stream` fed by one shared Postgres `LISTEN` connection; resumes after `Last-Event-ID`; membership checked on every connect.
- Better Auth tables in migration 0005, used through a restricted `vap_auth` role.
- Fix found in the smoke check: a closed browser tab no longer crashes the portal.

## Unreleased — 2026-12-03 (portal I5)

- Record each call's cost: one `cost_lines` row per priced quantity of each agent turn (from `response.done` usage) and each caller transcription (from its usage), next to the matching transcript line.
- Live phone-line estimate (started minutes × `PHONE_RATE_SKU`), call running total in `calls.cost_total_usd` with `cost_basis`, and a `cost` notification on each change.
- Add price rates for cached realtime input and for transcription models (migration 0004).
- Default caller transcription model is now `gpt-realtime-whisper`; OpenAI marks `gpt-4o-mini-transcribe` deprecated.
- The fake OpenAI helper now sends usage numbers.

## Unreleased — 2026-12-02 (portal I4)

- Keep the sideband socket open for the whole call; the greeting is sent on it.
- Turn on caller transcription (`OPENAI_TRANSCRIBE_MODEL`, default `gpt-4o-mini-transcribe`, Spanish).
- Save agent and caller lines to `transcript_lines` with a per-call `seq`, and `pg_notify('call_events', {tenant_id, call_id, kind, seq})` for each line and status change.
- Mark calls ended on socket close; log accepted, greeting, errors and hang-up to `call_events` without text; sweep calls stuck live as `abandoned` (new status).
- Add dev helpers `npm run fake-openai -w apps/agent` and `npm run listen -w @vap/db`.

## Unreleased — 2026-12-02 (portal I3)

- Move the business profile type, Fumifaster profile and prompt builder to `packages/context` (shared with the portal).
- The webhook finds the business by the called number (`X-Called-Number`, then `To`), records the call with its published context version, and accepts with that version's instructions; unknown numbers are rejected and logged by call ID only.
- Replace the in-memory `CallRegistry` with the unique `calls.openai_call_id`; a repeat delivery after a failed accept retries it.
- Add the `tenant_for_number()` database function, optional `OPENAI_API_BASE` / `OPENAI_REALTIME_URL` settings, and `npm run webhook:test -w apps/agent`.
- Fix: a dropped idle Postgres connection no longer crashes the agent.
- The TwiML Bin needs `?X-Called-Number={{To}}` (see docs/local-test-setup.md); not yet applied or verified on a real call.

## Unreleased — 2026-12-02 (portal I1)

- Add local Postgres 17 in Podman (`npm run db:up`, `db:migrate`, `db:seed`, `db:reset`, `db:generate`) on 127.0.0.1:5433.
- Add the Drizzle schema for every planned portal table, including cost, tool call, score, rating, gaps and follow-up fields; money as `numeric(12,6)`.
- Add row-level security on every tenant table and `withTenant()` / `withAdmin()` helpers; the runtime login has no table rights until it switches role.
- Seed Fumifaster and a Demo business with context v1 and price rates from `docs/costs.md`.
- `npm run verify` now starts the database first; a test proves no business can read or write another's rows in any table.

## Unreleased — 2026-12-02 (portal I0)

- Convert to npm workspaces: agent moved to `apps/agent/`, empty `packages/db/` placeholder, shared `tsconfig.base.json`.
- Add root `verify` (typecheck + tests in every workspace), `check` and `test` scripts; `.env` stays at the repository root.
- Add `docs/portal/PROGRESS.md` to track the call portal iterations.
- No behavior change.

## Unreleased — 2026-12-02 (docs)

- Add docs/local-test-setup.md: LastPass secrets, .env on port 3100, Tailscale Funnel, OpenAI webhook, Twilio number via TwiML Bin, Mexico forwarding plan.
- Add docs/costs.md with list prices, a per-call estimate and a spend log.
- First live call still pending.

## 0.1.0 — 2026-12-01 (prototype)

- Introduce a signed incoming-call webhook, SIP acceptance and a sideband greeting.
- Add a public-information business profile and Spanish prompt builder.
- Add in-memory duplicate-call protection and unit tests.
- Not deployed or live-call verified; lead capture and all business actions remain planned.
