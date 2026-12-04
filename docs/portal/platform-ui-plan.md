---
aliases: [platform UI plan, portal redesign, admin console, developer console, roles and permissions, feature flags, design loop]
reviewed: 2026-12-03
---

# Platform UI plan: modern workspace, roles, feature flags and admin console

**One-line:** a 12-iteration loop that turns the call portal into a multi-tenant platform: a neutral modern look, a sidebar layout that can grow, real roles and permissions, per-business feature switches, and an admin and developer console for the platform owner.

**Up:** [Call portal progress](PROGRESS.md). The build loop (I0–I19) is done; this loop changes the look, the layout and who may do what. Owner gates H1 (real test call), D4 (review model) and H2 (privacy sign-off) from the build loop still apply and are not blocked by this work.

**Status (2026-12-03):** `current`: all 12 iterations done (P1–P12). The loop is finished. Direction approved by the owner on 2026-12-03 ("that all looks good"), including the admin/developer console. Nothing below is built yet.

## What changes, in short

- **Look:** neutral greys, one blue accent, Inter, 6–8 px corners, light and dark. Each business may later set a logo and accent colour, checked for contrast. The consulting site's parchment theme was considered and dropped: this is a work tool for many businesses, so it should feel familiar, not branded.
- **Layout:** a left sidebar grouped into Work, Agent, Insights and Setup, with a business switcher, a top bar with search (Ctrl+K) and notifications. New features become new sidebar items.
- **Repeatable pages:** list pages (table, saved views, filters, columns), record pages (header, tabs, side panel), settings pages (sections with their own save), and shared empty, loading and error states.
- **Access:** named permissions, five business roles and four platform roles, checked on the server for every action. Row-level security keeps businesses apart underneath.
- **Feature switches:** every feature has a key; the platform turns it on or off per business, with a platform-wide kill switch.
- **Admin and developer console:** a separate area for platform staff to manage businesses, features, roles, staff, rates, health, the audit log and developer tools.

![Two areas of the portal: the business workspace with Work, Agent, Insights and Setup, and the admin and developer console with Businesses, Access, Operations and Developer; the console can view a business read-only.](diagrams/platform-areas.svg)

*Planned. Source: [platform-areas.mmd](diagrams/platform-areas.mmd).*

## Roles and permissions

Today the portal has two business roles (owner can edit, member is read-only) and one platform admin, taken from the `PLATFORM_ADMIN_EMAILS` environment variable. The plan replaces both with permissions grouped into roles.

**A permission** is a `resource:action` string, for example `calls:read` or `context:publish`. **A role** is a named set of permissions. Code only ever asks "may this user do `context:publish` here?", never "is this user an owner?", so roles can change without touching code.

### Business roles (planned)

The table below lists the five fixed business roles and what each is for. Custom roles per business come later (see [Deferred](#deferred)).

| Role | For | Can | Cannot |
|---|---|---|---|
| Owner | the business owner | everything in the business, including billing and deleting members | — |
| Admin | an office manager | team, settings, numbers, knowledge, tools | billing, transfer ownership |
| Manager | a supervisor | calls, transcripts, scores and ratings, follow-ups, knowledge drafts | publish knowledge, team, settings |
| Staff | someone who calls people back | follow-ups assigned to them, calls linked to those follow-ups | other calls, scores, settings |
| Viewer | read-only access | read calls, follow-ups and knowledge | any change |

### Platform roles (planned)

The table below lists the platform staff roles. Platform roles live in a database table, not the environment variable; the variable stays only to create the first platform owner.

| Role | For | Can |
|---|---|---|
| Platform owner | you | everything, including platform staff, roles and kill switches |
| Developer | engineering | health, jobs, events, config viewer, call replay, feature switches; view-as businesses |
| Support | helping a business | view-as businesses (read-only), audit log; no cost figures |
| Billing | money | rates, usage and cost per business; no transcripts |

### Permission catalog (first version)

The list below is the starting catalog, by resource. It lives in one file in code (`packages/auth/permissions.ts`, planned) so the roles matrix in the console is generated from it.

- **Business:** `calls:read`, `calls:read_transcript`, `calls:read_cost`, `calls:rate`, `follow_ups:read`, `follow_ups:read_assigned`, `follow_ups:write`, `context:read`, `context:edit`, `context:publish`, `tools:configure`, `insights:read`, `team:read`, `team:manage`, `settings:edit`, `numbers:manage`, `branding:edit`, `billing:read`.
- **Platform:** `tenants:read`, `tenants:create`, `tenants:suspend`, `tenants:view_as`, `features:manage`, `features:kill_switch`, `roles:manage`, `platform_team:manage`, `rates:manage`, `usage:read`, `audit:read`, `health:read`, `jobs:manage`, `events:read`, `config:read`, `replay:run`.

### How a request is checked

Every server function goes through the same check. The UI uses the same answers to hide what a person cannot use, but the server check is the one that counts.

![Flowchart of the access check: signed in, then console or business; console requests need a platform permission and are audited; business requests need membership or view-as, then a business permission, then the feature switched on, then the query runs under row-level security.](diagrams/access-check.svg)

*Planned. Source: [access-check.mmd](diagrams/access-check.mmd).*

Rules that go with it:

- **Hidden means not found.** A page you have no permission for returns "not found", as the admin pages do today, so its existence is not revealed.
- **View-as is read-only.** Platform staff can see a business as its owner would, with a banner, and every view is audited. There is no "act as" that writes on a business's behalf.
- **Every console write is audited** with who, what, which business, before and after, and a reason. Dangerous actions (suspend a business, kill switch, change a platform role) need the name typed to confirm.
- **Secrets are never shown.** The config viewer shows which settings are set, masked.

## Feature switches

A **feature switch** (feature flag) is an on/off setting per feature and per business, sometimes with settings of its own.

- **Catalog:** a `features` table with key, name, description, stage (`alpha`, `beta`, `ready`), default (on or off) and whether it is platform-wide killable.
- **Per business:** a `tenant_features` table with business, key, on/off, optional settings (JSON), who changed it, when and why.
- **Decision order:** platform kill switch off → off. Otherwise the business's own setting, if any. Otherwise the feature's default.
- **Where it applies:** sidebar items, page access and server functions all ask the same `isEnabled(tenant, key)` function.

The list below gives the first features to put behind switches, all features that exist today, so nothing changes for current businesses when switches arrive.

- `follow_ups` (the board), `knowledge_gaps` (unanswered-questions panel), `scoring` and `scoring.ai_reviewer` (with model settings), `tools.<name>` for each tool (today `tools.test_lookup`), `live_transcript`, `retention` (with days as its setting), `branding`.

## The admin and developer console

A separate area at `/console`, with its own sidebar, available only to platform roles. The current `/admin` pages move into it.

The table below lists the console's sections, what each contains and the permission it needs.

| Section | Contains | Needs |
|---|---|---|
| Businesses | list with live calls, today's cost and score; business page with tabs: Overview, Features, Users and roles, Numbers, Agent, Usage and cost, Audit, Danger zone (suspend, delete) | `tenants:read` and per-tab permissions |
| New business | create a business, its first owner and draft knowledge (exists today) | `tenants:create` |
| Features | catalog with stage and default; per-feature rollout across businesses; kill switch | `features:manage`, `features:kill_switch` |
| Roles | matrix of roles × permissions, generated from the catalog; read-only at first | `roles:manage` |
| Platform team | staff users and their platform roles; invite and remove | `platform_team:manage` |
| Pricing and rates | price rates (exists today) | `rates:manage` |
| Usage | cost and minutes per business per month | `usage:read` |
| Audit log | every console write and every view-as, filterable, never editable | `audit:read` |
| Health | agent, worker and database status (exists today) | `health:read` |
| Developer: Jobs | scoring queue: queued, running, failed; retry a failed job | `jobs:manage` |
| Developer: Events | recent `call_events` and notifications per call, to debug live updates | `events:read` |
| Developer: Config | which environment settings are set (masked), versions, current models | `config:read` |
| Developer: Replay | replay a call fixture through the fake OpenAI server against a test business | `replay:run` |

## Iterations

Each iteration is one pull request, run by the loop below. The order follows the dependencies shown here.

![Flowchart of iteration order: P1 theme, P2 shell, then P3 roles and P4 feature flags on one branch and P5 list and record patterns and P6 follow-ups and knowledge on another; P7 business setup, P8 to P10 console, P11 polish, P12 test batch.](diagrams/iteration-order.svg)

*Planned. Source: [iteration-order.mmd](diagrams/iteration-order.mmd).*

### P1: Theme and base components

Neutral palette with a blue accent, light and dark, kept as shadcn/ui-named CSS variables. Inter self-hosted (no Google Fonts request). Add the base components built on Radix (a free library of accessible building blocks): dialog, sheet, dropdown menu, tooltip, tabs, toast, select, checkbox, switch, command palette. Restyle the existing button, badge, input and table.

**Done when:** every current page renders in the new look in light and dark; text pairs pass WCAG AA contrast (4.5:1); verify passes.

### P2: App shell

Left sidebar grouped into Work, Agent, Insights, Setup; business switcher at its top; collapsible; a drawer on phones. Top bar with search (Ctrl+K) that jumps to pages and finds calls by topic or last digits, notifications placeholder and user menu (sign out, theme). Breadcrumbs on record pages.

**Done when:** every page uses the shell at 1280 px and 375 px; Ctrl+K opens search; the view-as banner still shows.

### P3: Roles and permissions

Permission catalog in one shared file; the five business roles and four platform roles; a `platform_staff` table replacing the environment-variable list (the variable only seeds the first owner); one `can(user, permission, tenant)` function used by every server function; the UI hides what you cannot use. Existing owners become Owner, existing members become Viewer.

**Done when:** every server function checks a named permission; a Viewer can change nothing; a Staff user sees only assigned follow-ups; platform roles come from the database.

### P4: Feature switches

`features` and `tenant_features` tables, `isEnabled()`, and the first feature keys above, all defaulting to how things work today. Sidebar, pages and server functions respect them.

**Done when:** switching `follow_ups` off for a business hides the board and its server functions refuse; switching it back restores it.

### P5: List and record patterns, applied to Calls

A shared data table: saved views ("All", "Live now", "Needs follow-up", "Low score"), filters as chips, column choice and order remembered per user, URL keeps the state. A record page layout: header with key facts and actions, tabs (Transcript, Score, Tools, Cost), side panel. Calls moves onto both.

**Done when:** Calls uses the patterns at both widths; live updates and the existing browser tests still pass.

### P6: Follow-ups and Knowledge on the patterns

Follow-ups board and a list view of the same items; Staff see only their own. Context editor becomes **Knowledge**: sections as settings-style cards, draft/publish bar, version history, gaps panel.

**Done when:** both pages use the shared patterns and respect roles and switches.

### P7: Business setup area

Settings pages pattern; Team (invite by email, change role, remove), Business profile, Phone numbers (read-only list at first), Tools (switch per tool, within what the platform allows).

**Done when:** an Admin can manage team and settings; a Manager cannot see Setup.

### P8: Console: businesses

`/console` with its own sidebar; current admin pages move in. Businesses list and business page with tabs: Overview, Features (switch per feature with reason), Users and roles, Usage and cost, Audit, Danger zone (suspend with typed confirmation; suspended businesses' numbers stop accepting calls).

**Done when:** platform owner can switch a feature for one business from its page and see it in the audit log; Support can open the page but not change anything.

### P9: Console: access and audit

Features catalog with per-feature rollout and kill switch; Roles matrix (read-only); Platform team (invite, change platform role); Audit log with filters (who, business, action, date).

**Done when:** the kill switch turns a feature off for every business at once; every console write appears in the audit log.

### P10: Console: developer tools

Jobs (queue, failures, retry), Events (recent events per call), Config (masked settings, versions, models), Replay (run a fixture against a test business), Health moved in.

**Done when:** a failed scoring job can be retried from the console; config shows no secret values.

### P11: Branding, sign-in and polish

Per-business logo and accent colour in Setup, with a contrast check that refuses unreadable colours; sign-in page restyled. A pass over every page at 375 px, in dark mode and with the keyboard: no horizontal scroll, visible focus everywhere, reduced motion respected.

**Done when:** a business's accent shows only in its own workspace; all pages pass the polish checklist.

### P12: Test batch

Following the build loop's rule, new automated tests wait until the end: a permission matrix test (every role × every server function), feature-switch tests, console audit tests, and browser tests for the shell, Ctrl+K, a Staff user, a suspended business and the kill switch. Existing tests are updated as pages move.

**Done when:** verify passes with the new tests.

## Defaults the owner can overrule

- **Accent colour:** blue. **Font:** Inter. **Language:** English only, strings kept in message files so Spanish can be added.
- **Roles are fixed** (five business, four platform); custom roles are deferred.
- **No "act as":** platform staff can view a business, not act inside it.
- **Console path:** `/console`; `/admin` links redirect there.

## Deferred

Not in this loop, to decide later: custom roles per business; plans and billing (bundles of features per price); public API keys and webhooks for businesses; Spanish interface; compact/comfortable density; single sign-on for businesses.

## Loop protocol (for the agent)

Run from the agent worktree `~/Projects/.worktrees/Voice-agent-platform`, never the main folder.

1. Fetch `origin/main` and read the tracker below. Pick the first `todo` row whose dependencies are `done`.
2. If the worktree has changes you did not make, stop and ask. Otherwise `git switch -c portal/<id>-<slug> origin/main`.
3. Build only that row's card. If the card is wrong, do the smallest sensible thing and record it under **Plan deviations** in the PR and the tracker notes.
4. Check: `npm run verify` must pass (existing tests use `data-testid`s; keep them or update the test in the same PR). Look at the changed pages in the browser pane at 1280 px and 375 px, light and dark.
5. Set the row to `done` with PR link, date and notes; add a line under `## Unreleased` in `CHANGELOG.md`.
6. Commit, push, open a ready PR (`GH_TOKEN="$(gh auth token --user Yeshua933)" gh pr create --fill-first --base main`), merge it (squash) and continue with the next row.
7. Stop only for a real decision, a check still failing after 3 attempts, spending money, or when every row is `done`. No new automated tests before P12.

Start it with:

```text
/loop Work the platform UI loop: follow "Loop protocol (for the agent)" in docs/portal/platform-ui-plan.md on origin/main of the voice agent repo (agent worktree ~/Projects/.worktrees/Voice-agent-platform). One iteration per run, merge, continue.
```

## Tracker

Statuses: `todo`, `in_progress`, `done`, `blocked`.

| ID | Iteration | Depends on | Status | PR | Updated | Notes |
|---|---|---|---|---|---|---|
| P1 | Theme and base components | — | done | [PR 25](https://github.com/Yeshua933/Voice-agent-platform/pull/25) | 2026-12-03 | Zinc neutrals + blue accent, light/dark, Inter self-hosted; Radix-based dialog, sheet, menu, tooltip, tabs, switch, checkbox, command, toast; all text pairs ≥4.5:1. Old hand-made sheets kept (restyled) until P5/P6 |
| P2 | App shell | P1 | done | [PR 26](https://github.com/Yeshua933/Voice-agent-platform/pull/26) | 2026-12-03 | Sidebar (Work, Agent, Setup, Platform; collapsible, phone drawer), business switcher menu, breadcrumbs, Ctrl+K search (pages + calls by topic/digits), notifications placeholder, user menu with System/Light/Dark theme. Context relabelled Knowledge in the nav (page rename in P6); Insights group hidden until it has a page |
| P3 | Roles and permissions | P2 | done | [PR 27](https://github.com/Yeshua933/Voice-agent-platform/pull/27) | 2026-12-03 | Catalog and roles in `apps/portal/src/lib/access.ts` (not `packages/auth`: only the portal uses it yet). `platform_staff` table (migration 0011); `member.role` 'member' → 'viewer'. Every server function and both live streams check a permission; pages hide and 404. View-as is now read-only (was owner-level). `npm run db:seed-roles` adds one test user per role. Smoke: 9 roles checked by sign-in |
| P4 | Feature switches | P3 | done | [PR 28](https://github.com/Yeshua933/Voice-agent-platform/pull/28) | 2026-12-03 | `features` + `tenant_features` (migration 0012, RLS on tenant_features), catalog seeded in the migration; `featureStates`/`isEnabled`/`setTenantFeature` in `@vap/db`. Gated: follow_ups, knowledge_gaps, scoring (portal + worker), tools.test_lookup; scoring.ai_reviewer and branding are catalogued for D4/P11. `setBusinessFeature` server function (features:manage, audited) ready for the P8 console. Deviation: live_transcript and retention not made switchable (see PR) |
| P5 | List and record patterns: Calls | P2 | done | [PR 29](https://github.com/Yeshua933/Voice-agent-platform/pull/29) | 2026-12-03 | `components/patterns/data-list.tsx` (view tabs, filter chips, columns menu with hide/reorder, responsive table) and `record-page.tsx` (header, tabs, side panel, phone sheet). Calls list is full width with views All / Live now / Today / Needs follow-up / Low score plus saved views; the call is a record page (Transcript, Score, Tools, Cost, Activity tabs). Deviation: columns and saved views are kept per user in the browser (localStorage), not the database |
| P6 | Follow-ups and Knowledge | P5 | done | [PR 30](https://github.com/Yeshua933/Voice-agent-platform/pull/30) | 2026-12-03 | Follow-ups: Board/List switch (list uses the P5 DataList), assignee filter, restyled columns, drawer on the shared Sheet. Knowledge: renamed, sections as cards with help text, sticky draft/publish bar with state, preview + changes + version history in a side column, gaps as a callout. Roles and switches unchanged from P3/P4 |
| P7 | Business setup area | P4, P6 | done | [PR 31](https://github.com/Yeshua933/Voice-agent-platform/pull/31) | 2026-12-03 | Settings pattern (`components/patterns/settings.tsx`); Team (add by email with role, change role, remove; owners protected, no self-change, at least one owner), Business (name, time zone; retention read-only until H2), Phone numbers (read-only), Tools (available tools, turned on per Knowledge version). Setup needs a manage permission, so Manager/Viewer/Staff do not see it. Fixed a flaky agent replay test (waited for ended, not for the scoring job) |
| P8 | Console: businesses | P4 | done | [PR 32](https://github.com/Yeshua933/Voice-agent-platform/pull/32) | 2026-12-03 | `/console` with its own sidebar; `/admin/*` redirects. Business page tabs: Overview, Features (switch + reason, audited), Users and roles (read-only), Usage and cost, Audit, Danger zone (suspend/unsuspend with typed name; migration 0013 adds `tenants.suspended_at` and `tenant_for_number` ignores suspended businesses). Smoke: owner/support/billing/developer each see the right tabs and controls |
| P9 | Console: access and audit | P8 | done | [PR 34](https://github.com/Yeshua933/Voice-agent-platform/pull/34) | 2026-12-03 | Features catalog (adoption, kill switch with reason + typed key, per-business rollout sheet), Roles and permissions matrix generated from `lib/access.ts`, Platform team (add/change/remove; no self-change; one platform owner kept), Audit log with who/business/action/date filters in the URL. Every console write is audited. No migration |
| P10 | Console: developer tools | P9 | done | [PR 36](https://github.com/Yeshua933/Voice-agent-platform/pull/36) | 2026-12-03 | Background jobs (counts, latest 200, retry failed → worker picks it up, audited), Live-update events (one call's timeline: events, line seq/speaker, tools, costs, score; never words), Configuration (settings set or not, secrets never shown, versions, migrations), Replay (fake OpenAI + private agent process; development or REPLAY_ENABLED only; audited). Health stays under Operations |
| P11 | Branding, sign-in and polish | P7, P10 | done | [PR 37](https://github.com/Yeshua933/Voice-agent-platform/pull/37) | 2026-12-03 | Branding (migration 0014: `tenants.accent_color`, `logo_data`; Settings → Branding behind the `branding` feature and `branding:edit`; accent refused below 4.5:1 on white with a darker suggestion; dark mode derives a lighter shade; logo served from `/api/branding/logo` to members only, scripts blocked). Suspended banner. New sign-in page. Sweep: 21 pages at 375 px dark with no horizontal scroll, focus ring on every tab stop, skip-to-content link |
| P12 | Test batch | P11 | done | [PR 38](https://github.com/Yeshua933/Voice-agent-platform/pull/38) | 2026-12-04 | +45 tests (verify: 62 → 107). Unit: roles map invariants, colour contrast (17). DB: feature switch order, kill switch, RLS on switches, suspension (5). Browser (+23): page-access matrix for all 9 roles × 13 pages, Staff assigned-only, Viewer/Manager limits, read-only view-as, sidebar, Ctrl+K, theme, skip link, team changes, console feature switch + audit, kill switch, suspension, Support read-only, platform staff audit, branding. Found and fixed: Staff could not open their assigned call (page guard too strict) |
