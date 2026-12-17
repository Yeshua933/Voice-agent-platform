#!/usr/bin/env node
// Syncs project Markdown documentation from the Vault into `docs/project/` so the in-app
// Owner/Admin/Partner Documentation hub always stays in sync with plain Markdown source files.
// Everything under `private/` (and any legacy excluded paths) remains Vault-only and is never copied.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const targetDir = path.join(repoRoot, "docs", "project");

// Vault-only private founder folders/notes that must never be copied into the app repository.
const EXCLUDED_TOP_LEVEL_DIRS = new Set(["private"]);
const EXCLUDED_RELATIVE_PATHS = new Set([
  "business/platform-licensing-and-ventures.md",
  "business/us-wellness-growth-venture.md",
]);

const candidates = [
  process.env.VAULT_VOICE_DOCS,
  path.join(os.homedir(), "Projects", "Documentation", "SyncedProjects", "voice-agent-platform"),
  path.join(os.homedir(), "Documents", "ChatGPT", "vault", "SyncedProjects", "voice-agent-platform"),
].filter(Boolean);

const sourceDir = candidates.find((dir) => existsSync(dir));
if (!sourceDir) {
  console.error("Could not find Vault voice-agent-platform docs. Set VAULT_VOICE_DOCS=/path/to/voice-agent-platform.");
  process.exit(1);
}

rmSync(targetDir, { recursive: true, force: true });
mkdirSync(targetDir, { recursive: true });

let count = 0;
let skippedPrivate = 0;

function copyMarkdown(fromDir, toDir, prefix = "") {
  for (const entry of readdirSync(fromDir)) {
    const src = path.join(fromDir, entry);
    const dst = path.join(toDir, entry);
    const rel = prefix ? `${prefix}/${entry}` : entry;
    const stat = statSync(src);
    if (stat.isDirectory()) {
      if (!prefix && EXCLUDED_TOP_LEVEL_DIRS.has(entry)) {
        skippedPrivate++;
        continue;
      }
      copyMarkdown(src, dst, rel);
    } else if (entry.endsWith(".md")) {
      if (EXCLUDED_RELATIVE_PATHS.has(rel)) {
        skippedPrivate++;
        continue;
      }
      mkdirSync(path.dirname(dst), { recursive: true });
      cpSync(src, dst);
      count++;
    }
  }
}

copyMarkdown(sourceDir, targetDir);
console.log(
  `Synced ${count} Markdown files from ${sourceDir} into docs/project/ (skipped ${skippedPrivate} private Vault folder/file entries).`,
);
