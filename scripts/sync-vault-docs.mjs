#!/usr/bin/env node
// Syncs project Markdown documentation from the Vault into `docs/project/` so the in-app
// Owner/Admin Documentation viewer always stays in sync with plain Markdown source files.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const targetDir = path.join(repoRoot, "docs", "project");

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
function copyMarkdown(fromDir, toDir) {
  for (const entry of readdirSync(fromDir)) {
    const src = path.join(fromDir, entry);
    const dst = path.join(toDir, entry);
    const stat = statSync(src);
    if (stat.isDirectory()) {
      copyMarkdown(src, dst);
    } else if (entry.endsWith(".md")) {
      mkdirSync(path.dirname(dst), { recursive: true });
      cpSync(src, dst);
      count++;
    }
  }
}

copyMarkdown(sourceDir, targetDir);
console.log(`Synced ${count} Markdown files from ${sourceDir} into docs/project/.`);
