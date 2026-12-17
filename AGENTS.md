# Voice Agent Platform — Agent Instructions

## Git safety

Never switch branches, stash, reset, or rebase in `~/Projects/Apps/voice-agent-platform`. Make all changes in the shared agent worktree `~/Projects/.worktrees/Voice-agent-platform` on a fresh branch off `origin/main`. Publish with Yeshua's personal GitHub account (`GH_TOKEN="$(gh auth token --user Yeshua933)" gh pr create ...`) without switching the active `gh` account.

## Three-way documentation sync rule

Whenever project documentation changes, synchronize **all three surfaces** in the same task:

1. **Vault (`Yeshua933/vault` under `SyncedProjects/voice-agent-platform/`):** Canonical home for business, financial, operational, and active-work Markdown notes. Edit in `~/Projects/.worktrees/vault` and open a ready pull request.
2. **Repository (`docs/project/`, `docs/`, `docs/help/`, `docs/demos/`, `CHANGELOG.md`):** Run `npm run docs:sync` (`scripts/sync-vault-docs.mjs`) to mirror Vault Markdown files into `docs/project/` (founder-private notes listed in `EXCLUDED_RELATIVE_PATHS` stay Vault-only and are never copied into the app repo).
3. **Live portal (`https://voice.whitetower.app/console/docs` and `/help`):** Merging the `Voice-agent-platform` pull request builds and deploys the updated Markdown files directly into the live HTML/Markdown documentation hub and customer Help Center.

## Privacy & access boundaries

- Never store secrets, raw transcripts, personal caller data, or unnecessary personal emails in git or Markdown docs.
- Customer Help Center (`/help`) reads only `docs/help/*.es.md` and `*.en.md`.
- Console Documentation (`/console/docs`) enforces server-side role filtering (`platform_owner` sees all repo/synced docs; `partner` sees commercial, branding, demo, and pilot docs without raw financials or server deploy internals).

## Verification

- Typecheck all workspaces: `npm run check`
- Unit tests: `npm run test -w @vap/context`, `npm run test -w @vap/scoring`, `npm run test -w @vap/mail`, `npm run test -w @vap/portal`
- Production portal build: `npm run build -w @vap/portal`
