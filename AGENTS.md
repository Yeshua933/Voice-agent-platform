# Voice Agent Platform — Agent Instructions

## Git safety

Never switch branches, stash, reset, or rebase in `~/Projects/Apps/voice-agent-platform`. Make all changes in the shared agent worktree `~/Projects/.worktrees/Voice-agent-platform` on a fresh branch off `origin/main`. Publish with Yeshua's personal GitHub account (`GH_TOKEN="$(gh auth token --user Yeshua933)" gh pr create ...`) without switching the active `gh` account.

## Three-way documentation sync rule

Whenever project documentation changes, synchronize **all three surfaces** in the same task:

1. **Vault (`Yeshua933/vault` under `SyncedProjects/voice-agent-platform/`):** Canonical home organized by the Vault Startup Project Layout (`Templates/Startup Project Layout.md`) one-word domain folders (`business/`, `product/`, `design/`, `marketing/`, `operations/`, `legal/`, `financials/`, `technical/`, and Vault-only `private/`). Edit in `~/Projects/.worktrees/vault` and open a ready pull request.
2. **Repository (`docs/project/`, `docs/`, `docs/help/`, `docs/demos/`, `CHANGELOG.md`):** Run `npm run docs:sync` (`scripts/sync-vault-docs.mjs`) to mirror non-private Vault Markdown files into `docs/project/` (everything inside `private/**` stays Vault-only and is skipped automatically).
3. **Live portal (`https://voice.whitetower.app/console/docs` and `/help`):** Merging the `Voice-agent-platform` pull request builds and deploys the updated Markdown files directly into the live HTML/Markdown documentation hub and customer Help Center.

## Privacy & access boundaries

- Never store secrets, raw transcripts, personal caller data, or unnecessary personal emails in git or Markdown docs.
- Keep founder-only governance, equity, and IP licensing notes inside Vault `private/` so they never enter this repository.
- Customer Help Center (`/help`) reads only `docs/help/*.es.md` and `*.en.md`.
- Console Documentation (`/console/docs`) enforces server-side role filtering by domain folder (`platform_owner` sees all synced/repo docs; `partner` sees `business/`, `product/`, `design/`, `marketing/`, `operations/`, `legal/`, `README.md`, `ROADMAP.md`, demos, and customer help previews without `financials/`, `technical/`, `ACTIVE.md`, or `BACKLOG.md`).

## Verification

- Typecheck all workspaces: `npm run check`
- Unit tests: `npm run test -w @vap/context`, `npm run test -w @vap/scoring`, `npm run test -w @vap/mail`, `npm run test -w @vap/portal`
- Production portal build: `npm run build -w @vap/portal`
