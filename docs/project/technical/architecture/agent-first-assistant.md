---
aliases:
  - portal chatbot
  - screen-aware assistant
  - agent-first portal
---

# Agent-first screen-aware assistant architecture

**One-line:** Embedded bilingual copilot for Admin Console (`platform_owner` default-on) and client businesses (`ai_assistant` opt-in), built on the reusable `@vap/agent-ui` low-token protocol.

**Up:** [Technical reference](../README.md) · [Project map](../../README.md) · [Agent-First App Standard](../../../../Templates/Agent-First%20App%20Standard.md).

**Status (2026-12-18):** Implemented on `feat/agent-first-assistant` in `Yeshua933/Voice-agent-platform` (`packages/agent-ui` + `apps/portal` + migration `0032_ai_assistant_feature.sql`). Typecheck, unit tests, and production build pass locally. Review by 2027-03-01.

## Access & rollout policy

- **Platform owner (`platform_owner`):** Enabled by default across `/console/*` and business views (`scope = "platform"`).
- **Client businesses:** **Off by default** via migration `0032_ai_assistant_feature.sql` (`features.key = 'ai_assistant'`, `default_enabled = false`, `killable = true`). Turned on per business from `Console → Features` (or killed globally).
- **Other platform roles (`partner`, `developer`, `support`, `billing`):** Off by default in Console; visible when viewing a business only if that business has `ai_assistant` enabled, with strictly read-only permissions.
- Enforced server-side in `getShell`, `askAssistant`, and `confirmAssistantAction` (`apps/portal/src/server/fns.ts`).

## Reusable core vs portal binding

This project serves as the reference implementation of the [Agent-First App Standard](../../../../Templates/Agent-First%20App%20Standard.md):

- **Reusable core (`packages/agent-ui`):** App-agnostic Protocol v1.0 (`ScreenContextSnapshot`, `compactScreenContext`, `resolveStandardAssistantAccess`), pluggable `TokenBudgetStore` (`InMemoryDailyBudgetStore` now; Postgres/Redis drop-in at scale), and generic OpenAI-compatible low-token `runAgentTurn` engine.
- **Screen Context Registry (`apps/portal/src/lib/screen-catalog.ts`, `assistant-context.tsx`):** Automatic structural metadata for all routes plus live `useRegisterScreenContext()` hooks on `/dashboard`, `/follow-ups`, `/console/features`, `/console/businesses`, and `/console/docs`. Serialized payload is hard-capped at `1,800` chars (no raw DOM scraping).
- **Portal tools & confirmed actions (`apps/portal/src/server/assistant-tools.ts`):**
  - Read tools (role-filtered, output capped at `1,100` chars): `get_screen_data`, `search_docs` (Help Center for clients, full Docs Hub for owner), and `navigate_to`.
  - Write proposals (confirmation-gated, re-verified on `confirmAssistantAction`): `propose_dashboard_layout`, `propose_add_faq_draft` (draft only, never auto-publishes), `propose_update_follow_up`, and `propose_toggle_feature` (platform owner only, audited to `admin_audit`).
  - Gate D3 preserved: client roles never receive platform USD costs or admin resources.
- **UI drawer (`apps/portal/src/components/assistant/assistant-drawer.tsx`):** Collapsible right-side bilingual (`en-US` / `es-MX`) drawer opened from the header trigger or `Ctrl + .`, displaying the live active-screen pill, expandable compact JSON inspector, screen-specific quick prompts, navigation buttons, Apply/Dismiss cards, and per-turn token telemetry.

## Model & token budget configuration

Configured via environment variables (`.env.example`):

- `ASSISTANT_PROVIDER=auto` (`openai` when `OPENAI_API_KEY` or `ASSISTANT_API_KEY` is set; `local` zero-token fallback otherwise or when `ASSISTANT_PROVIDER=local`).
- `ASSISTANT_MODEL=gpt-4.1-nano` (overridable to `gpt-5-nano`, `gpt-4o-mini`, or any OpenAI-compatible local/hosted model via `ASSISTANT_API_BASE`).
- `ASSISTANT_MAX_OUTPUT_TOKENS=380`, `ASSISTANT_DAILY_TOKEN_CAP=100000`, 6-message sliding history window, max 2 tool rounds per turn.

## Related

- [Agent-First App Standard](../../../../Templates/Agent-First%20App%20Standard.md)
- [Transcript portal architecture](transcript-portal.md)
- [Platform overview](../../product/platform-overview.md)
