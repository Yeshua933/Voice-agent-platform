#!/usr/bin/env node
// Incremental, hash-tracked English -> Mexican Spanish translator for Voice Agent Platform docs.
// Compatible with `docs-hub/scripts/translate-docs.mjs` (same 8-char SHA-256 `source_hash` contract).
//
// Usage:
//   # Audit all canonical Vault + repo docs (no API key needed)
//   npm run docs:translate -- --check
//   # Audit specific domains only
//   npm run docs:translate -- --domains overview,business,product,design,marketing,operations,legal --check
//   # Translate only missing/stale docs via Gemini Flash (or OPENAI_API_KEY)
//   GEMINI_API_KEY=... npm run docs:translate
//   # Translate only repo-native docs (e.g., docs/demos/README.md)
//   GEMINI_API_KEY=... npm run docs:translate -- --scope repo
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const IGNORED_DIRS = new Set(["archive", "_ops", "private", "node_modules", ".git", ".obsidian", "help", "project", "portal", "diagrams"]);
const DEFAULT_EXCLUDE = "ACTIVE.md,BACKLOG.md,CHANGELOG.md,AGENTS.md,CLAUDE.md";
const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9_-]{20,}/,
  /whsec_[A-Za-z0-9_-]{16,}/,
  /AIza[0-9A-Za-z_-]{35}/,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
];

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith("--")) {
      args[key] = true;
    } else {
      args[key] = next;
      i++;
    }
  }
  return args;
}

export function computeSourceHash(markdownBody) {
  const normalized = String(markdownBody ?? "")
    .replace(/\r\n/g, "\n")
    .trim();
  return createHash("sha256").update(normalized, "utf8").digest("hex").slice(0, 8);
}

export function parseFrontmatter(raw) {
  const match = String(raw ?? "").match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { meta: {}, body: String(raw ?? "") };
  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (kv) {
      meta[kv[1].trim()] = kv[2].trim().replace(/^['"]|['"]$/g, "");
    }
  }
  return { meta, body: raw.slice(match[0].length) };
}

export function toSpanishRelPath(relPath) {
  const clean = String(relPath ?? "").replace(/\\/g, "/");
  if (/\.es\.md$/i.test(clean)) return clean;
  if (/\.en\.md$/i.test(clean)) return clean.replace(/\.en\.md$/i, ".es.md");
  return clean.replace(/\.md$/i, ".es.md");
}

function walkCanonicalEnglish(root, prefix = "") {
  if (!existsSync(root)) return [];
  const results = [];
  for (const entry of readdirSync(root).sort()) {
    if (entry.startsWith(".")) continue;
    const full = path.join(root, entry);
    const rel = prefix ? `${prefix}/${entry}` : entry;
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (IGNORED_DIRS.has(entry.toLowerCase())) continue;
      results.push(...walkCanonicalEnglish(full, rel));
    } else if (entry.endsWith(".md") && !entry.toLowerCase().endsWith(".es.md")) {
      results.push(rel);
    }
  }
  return results;
}

function matchesDomains(relPath, domainSet) {
  if (!domainSet || domainSet.size === 0) return true;
  const parts = relPath.split("/");
  if (parts.length === 1) return domainSet.has("overview");
  const top = parts[0].toLowerCase();
  if (top === "demos") return domainSet.has("operations") || domainSet.has("demos");
  return domainSet.has(top);
}

function resolveVaultDir(explicitDir) {
  if (explicitDir) return path.resolve(explicitDir);
  const candidates = [
    process.env.VAULT_VOICE_DOCS,
    path.join(REPO_ROOT, "docs", "project"),
    path.join(os.homedir(), "Projects", "Documentation", "SyncedProjects", "voice-agent-platform"),
  ].filter(Boolean);
  return candidates.find((dir) => existsSync(dir)) ?? null;
}

const SYSTEM_PROMPT = `You are a technical & business documentation translator for WhiteTower Systems.
Translate the given Markdown document from English into natural, clear Mexican / Latin American business Spanish.

Strict rules:
1. Preserve ALL Markdown structure: headings (#, ##), tables, lists, bold/italic, blockquotes, and relative links [text](relative/path.md) (translate link text, NEVER alter URLs or file paths).
2. Translate signal labels cleanly:
   - **One-line:** -> **En una línea:**
   - **Up:** -> **Arriba:**
   - **Status (YYYY-MM-DD):** -> **Estado (YYYY-MM-DD):**
3. NEVER alter fenced code blocks (\`\`\`), CLI commands, environment variable names, file paths, repo names, URLs, or Mermaid syntax keywords (you may translate human-readable node labels inside Mermaid quotes while keeping diagram syntax valid).
4. Keep proper product/brand/company names unchanged (WhiteTower, Fumifaster, Hoteles Brisa Nopal, Firefly III, Twilio, OpenAI, Stripe, Tailscale, Lightsail, Playa del Carmen, etc.).
5. Output ONLY the translated Markdown body — no YAML frontmatter and no wrapping \`\`\`markdown fence.`;

async function translateWithGemini(markdownBody, apiKey, model) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: "user", parts: [{ text: markdownBody }] }],
      generationConfig: { temperature: 0.2 },
    }),
  });
  if (!res.ok) throw new Error(`Gemini API ${res.status}: ${(await res.text()).slice(0, 240)}`);
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  if (!text.trim()) throw new Error("Gemini API returned empty translation");
  return text.trim();
}

async function translateWithOpenAI(markdownBody, apiKey, model) {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: markdownBody },
      ],
    }),
  });
  if (!res.ok) throw new Error(`OpenAI API ${res.status}: ${(await res.text()).slice(0, 240)}`);
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content ?? "";
  if (!text.trim()) throw new Error("OpenAI API returned empty translation");
  return text.trim();
}

export function buildSpanishFrontmatter({ relPath, sourceHash, sourceMeta = {} }) {
  const lines = [
    "---",
    "lang: es",
    `translated_from: ${relPath}`,
    `source_hash: ${sourceHash}`,
    "index: false",
  ];
  for (const key of ["type", "visibility", "reviewed"]) {
    if (typeof sourceMeta[key] === "string" && sourceMeta[key].trim()) {
      lines.push(`${key}: ${sourceMeta[key].trim()}`);
    }
  }
  lines.push("---", "");
  return lines.join("\n");
}

function collectCandidates({ rootDir, label, explicitFile, domainSet, excludeFiles, force }) {
  const allFiles = explicitFile ? [explicitFile] : walkCanonicalEnglish(rootDir);
  const items = [];
  for (const relPath of allFiles) {
    if (!explicitFile) {
      if (!matchesDomains(relPath, domainSet)) continue;
      if (!relPath.includes("/") && excludeFiles.has(relPath.toLowerCase())) continue;
    }
    const absPath = path.join(rootDir, relPath);
    if (!existsSync(absPath)) continue;
    const raw = readFileSync(absPath, "utf8");
    if (SECRET_PATTERNS.some((re) => re.test(raw))) continue;
    const { meta, body } = parseFrontmatter(raw);
    if (String(meta.type ?? "").toLowerCase() === "stub") continue;

    const hash = computeSourceHash(body);
    const esRel = toSpanishRelPath(relPath);
    const esAbs = path.join(rootDir, esRel);
    let status = "missing";
    if (existsSync(esAbs)) {
      const { meta: esMeta } = parseFrontmatter(readFileSync(esAbs, "utf8"));
      if (!force && String(esMeta.translation ?? "").toLowerCase() === "manual") status = "manual";
      else if (!force && String(esMeta.source_hash ?? "").trim() === hash) status = "fresh";
      else status = "stale";
    }
    items.push({ label, relPath, esRel, esAbs, meta, body, hash, status });
  }
  return items;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const checkOnly = Boolean(args.check || args["dry-run"]);
  const force = Boolean(args.force);
  const scope = String(args.scope ?? "all").toLowerCase();
  const excludeFiles = new Set(
    String(args.exclude ?? DEFAULT_EXCLUDE)
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
  const domainSet = args.domains
    ? new Set(
        String(args.domains)
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
      )
    : null;

  const targets = [];
  if (scope === "all" || scope === "vault") {
    const vaultDir = resolveVaultDir(args.dir);
    if (vaultDir) targets.push({ rootDir: vaultDir, label: "project" });
  }
  if (scope === "all" || scope === "repo") {
    targets.push({ rootDir: path.join(REPO_ROOT, "docs"), label: "repo" });
  }

  const candidates = targets.flatMap((t) =>
    collectCandidates({
      rootDir: t.rootDir,
      label: t.label,
      explicitFile: args.file ? String(args.file) : null,
      domainSet,
      excludeFiles,
      force,
    }),
  );

  const fresh = candidates.filter((c) => c.status === "fresh").length;
  const manual = candidates.filter((c) => c.status === "manual").length;
  const todo = candidates.filter((c) => c.status === "missing" || c.status === "stale");

  console.log(`\n[docs:translate] scope=${scope}`);
  console.log(`  Checked: ${candidates.length} | Fresh: ${fresh} | Manual: ${manual} | Needs translation: ${todo.length}`);
  for (const item of todo) {
    console.log(`  - [${item.status.toUpperCase()}] ${item.label}/${item.relPath} -> ${item.label}/${item.esRel} (hash=${item.hash})`);
  }

  if (checkOnly) {
    process.exit(todo.length > 0 ? 2 : 0);
  }
  if (todo.length === 0) {
    console.log("  All target Spanish translations are up to date.");
    return;
  }

  const geminiKey = process.env.GEMINI_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;
  if (!geminiKey && !openaiKey) {
    console.error("\nSet GEMINI_API_KEY (recommended) or OPENAI_API_KEY to run translations, or pass --check to audit status.");
    process.exit(1);
  }

  const provider = geminiKey ? "gemini" : "openai";
  const model = args.model ?? (provider === "gemini" ? "gemini-2.5-flash" : "gpt-4o-mini");
  console.log(`\nTranslating ${todo.length} file(s) via ${provider} (${model})...`);

  for (const item of todo) {
    const translatedBody =
      provider === "gemini"
        ? await translateWithGemini(item.body.trimStart(), geminiKey, model)
        : await translateWithOpenAI(item.body.trimStart(), openaiKey, model);
    const fm = buildSpanishFrontmatter({ relPath: item.relPath, sourceHash: item.hash, sourceMeta: item.meta });
    mkdirSync(path.dirname(item.esAbs), { recursive: true });
    writeFileSync(item.esAbs, `${fm}${translatedBody}\n`, "utf8");
    console.log(`  ✓ Wrote ${item.label}/${item.esRel} (source_hash=${item.hash})`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void main();
}
