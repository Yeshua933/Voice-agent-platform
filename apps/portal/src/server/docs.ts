// Server-side Markdown documentation loader with strict path jailing, role-based access control,
// and in-memory caching so repeated catalog/doc requests run in sub-millisecond time without re-walking disk.
// Customer Help Center reads ONLY `docs/help/`; Admin Console Docs reads `docs/project/` + repo `docs/`.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { extractDocHeadings, extractDocTitle, markdownToHtml, wrapStandaloneHtml, type DocHeading } from "@vap/context";
import type { PlatformPermission, PlatformRole } from "../lib/access";

export type DocCategory =
  | "overview"
  | "business"
  | "product"
  | "design"
  | "marketing"
  | "operations"
  | "legal"
  | "financials"
  | "technical"
  | "customer_help";

export type DocLanguage = "en" | "es";
export type DocTranslationStatus = "fresh" | "stale" | "manual";

export interface DocMeta {
  id: string;
  baseId: string;
  title: string;
  category: DocCategory;
  source: "vault" | "repo" | "help";
  language: DocLanguage;
  pairedDocId?: string | null;
  translationStatus?: DocTranslationStatus | null;
  subfolders: string[];
  isFolderIndex: boolean;
  readingMinutes: number;
  pathLabel: string;
  excerpt: string;
}

export interface DocDetail extends DocMeta {
  markdown: string;
  html: string;
  headings: DocHeading[];
  standaloneHtml: string;
}

/** Lean wire payload sent to the browser (standalone HTML is wrapped lazily on Export HTML click). */
export type DocWireDetail = Omit<DocDetail, "standaloneHtml">;

export function toWireDoc(doc: DocDetail | null): DocWireDetail | null {
  if (!doc) return null;
  const { standaloneHtml: _omitted, ...wire } = doc;
  return wire;
}

// ---- Process-level docs cache (immutable per container deploy in prod; short 3s TTL in dev)

interface DocsCacheBucket {
  root: string;
  builtAt: number;
  entries: RawConsoleEntry[];
  fileText: Map<string, string>;
  sourceHashes: Map<string, string>;
  consoleLists: Map<string, DocMeta[]>;
  consoleDetails: Map<string, DocDetail | null>;
  helpLists: Map<string, DocMeta[]>;
  helpDetails: Map<string, DocDetail | null>;
}

const DEV_CACHE_TTL_MS = 3_000;
let cacheBucket: DocsCacheBucket | null = null;

export function clearDocsCache(): void {
  cacheBucket = null;
}

function getBucket(): DocsCacheBucket {
  const root = locateDocsRoot();
  const isProd = process.env.NODE_ENV === "production";
  if (cacheBucket && cacheBucket.root === root && (isProd || Date.now() - cacheBucket.builtAt < DEV_CACHE_TTL_MS)) {
    return cacheBucket;
  }
  cacheBucket = {
    root,
    builtAt: Date.now(),
    entries: scanCatalogEntries(root),
    fileText: new Map(),
    sourceHashes: new Map(),
    consoleLists: new Map(),
    consoleDetails: new Map(),
    helpLists: new Map(),
    helpDetails: new Map(),
  };
  return cacheBucket;
}

function readCachedFile(bucket: DocsCacheBucket, absPath: string): string {
  let md = bucket.fileText.get(absPath);
  if (md === undefined) {
    md = readFileSync(absPath, "utf8");
    bucket.fileText.set(absPath, md);
  }
  return md;
}

function cachedSourceHash(bucket: DocsCacheBucket, absPath: string): string {
  let h = bucket.sourceHashes.get(absPath);
  if (h === undefined) {
    h = computeDocSourceHash(readCachedFile(bucket, absPath));
    bucket.sourceHashes.set(absPath, h);
  }
  return h;
}

function roleCacheKey(role: PlatformRole, perms: readonly PlatformPermission[]): string {
  if (role === "platform_owner") return "platform_owner";
  if (role === "partner") return "partner";
  const usage = perms.includes("usage:read") ? "u" : "";
  const cfg = perms.includes("config:read") || role === "developer" ? "c" : "";
  return `${role}:${usage}${cfg}`;
}

function locateDocsRoot(): string {
  const candidates = [
    path.resolve(process.cwd(), "docs"),
    path.resolve(process.cwd(), "../../docs"),
    "/app/docs",
  ];
  return candidates.find((p) => existsSync(p)) ?? candidates[0]!;
}

function walkMarkdown(root: string, prefix = ""): string[] {
  if (!existsSync(root)) return [];
  const results: string[] = [];
  for (const entry of readdirSync(root).sort()) {
    const full = path.join(root, entry);
    const rel = prefix ? `${prefix}/${entry}` : entry;
    const stat = statSync(full);
    if (stat.isDirectory()) {
      results.push(...walkMarkdown(full, rel));
    } else if (entry.endsWith(".md")) {
      results.push(rel);
    }
  }
  return results;
}

function detectDocLanguage(pathLabel: string, markdown: string): DocLanguage {
  const lower = pathLabel.toLowerCase();
  if (lower.endsWith(".es.md")) return "es";
  if (lower.endsWith(".en.md")) return "en";
  const fm = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (fm) {
    const langMatch = fm[1]!.match(/^(?:lang|language)\s*:\s*['"]?([a-z-]+)/im);
    if (langMatch) {
      const code = langMatch[1]!.toLowerCase();
      if (code.startsWith("es")) return "es";
      if (code.startsWith("en")) return "en";
    }
  }
  return "en";
}

function parseFrontmatter(markdown: string): { meta: Record<string, string>; body: string } {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { meta: {}, body: markdown };
  const meta: Record<string, string> = {};
  for (const line of match[1]!.split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (kv) meta[kv[1]!.trim().toLowerCase()] = kv[2]!.trim().replace(/^['"]|['"]$/g, "");
  }
  return { meta, body: markdown.slice(match[0].length) };
}

export function computeDocSourceHash(markdown: string): string {
  const { body } = parseFrontmatter(markdown);
  const normalized = body.replace(/\r\n/g, "\n").trim();
  return createHash("sha256").update(normalized, "utf8").digest("hex").slice(0, 8);
}

function getTranslationStatus(
  bucket: DocsCacheBucket,
  entry: RawConsoleEntry,
  language: DocLanguage,
  md: string,
  pairedDocId: string | null,
  entryById: ReadonlyMap<string, RawConsoleEntry>,
): DocTranslationStatus | null {
  if (language !== "es" || entry.source === "help" || !pairedDocId) return null;
  const { meta } = parseFrontmatter(md);
  if ((meta.translation ?? "").toLowerCase() === "manual") return "manual";
  const sourceEntry = entryById.get(pairedDocId);
  if (!sourceEntry) return null;
  const expectedHash = cachedSourceHash(bucket, sourceEntry.absPath);
  const recordedHash = (meta.source_hash ?? "").trim();
  return recordedHash && recordedHash === expectedHash ? "fresh" : "stale";
}

function makeExcerpt(markdown: string): string {
  const oneLine = markdown.match(/\*\*(?:One-line|En una línea):\*\*\s*(.+)/i);
  if (oneLine) return oneLine[1]!.replace(/[*_`[\]]/g, "").slice(0, 160);
  const body = markdown.replace(/^---[\s\S]*?---\n/, "").replace(/^#.+$/gm, "").trim();
  const firstPara = body.split(/\n\s*\n/).find((p) => p.trim() && !p.trim().startsWith("|") && !p.trim().startsWith("```"));
  return (firstPara ?? "").replace(/\s+/g, " ").replace(/[*_`[\]]/g, "").slice(0, 160);
}

function estimateReadingMinutes(markdown: string): number {
  const body = markdown.replace(/^---[\s\S]*?---\n/, "");
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

function toBaseDocId(id: string): string {
  return id.replace(/\.(en|es)\.md$/i, "").replace(/\.md$/i, "");
}

function computeDocTreeMeta(id: string, category: DocCategory): { subfolders: string[]; isFolderIndex: boolean } {
  const parts = id.split("/");
  const fileName = parts.at(-1) ?? "";
  const isFolderIndex = /^readme(?:\.(?:en|es))?\.md$/i.test(fileName);
  // Drop prefix ("project" | "repo" | "help") and filename.
  const dirs = parts.slice(1, -1);
  // Strip leading domain directory when it matches the doc's category (e.g. project/technical/architecture/... -> ["architecture"]).
  const subfolders = dirs.length > 0 && dirs[0]!.toLowerCase() === category ? dirs.slice(1) : dirs;
  return { subfolders, isFolderIndex };
}

// ---- Customer Help Center (strictly jailed to `docs/help/`)

export function listHelpDocs(locale: string): DocMeta[] {
  const bucket = getBucket();
  const langSuffix = locale.toLowerCase().startsWith("es") ? ".es.md" : ".en.md";
  const cached = bucket.helpLists.get(langSuffix);
  if (cached) return cached;

  const helpDir = path.join(bucket.root, "help");
  const files = walkMarkdown(helpDir).filter((f) => f.endsWith(langSuffix));
  const list = files.map((file) => {
    const md = readCachedFile(bucket, path.join(helpDir, file));
    const slug = file.slice(0, -langSuffix.length);
    return {
      id: slug,
      baseId: slug,
      title: extractDocTitle(md, slug),
      category: "customer_help" as const,
      source: "help" as const,
      language: langSuffix === ".es.md" ? ("es" as const) : ("en" as const),
      subfolders: [],
      isFolderIndex: false,
      readingMinutes: estimateReadingMinutes(md),
      pathLabel: `docs/help/${file}`,
      excerpt: makeExcerpt(md),
    };
  });
  bucket.helpLists.set(langSuffix, list);
  return list;
}

export function readHelpDoc(slug: string, locale: string): DocDetail | null {
  if (!/^[a-z0-9-]+$/i.test(slug)) return null;
  const bucket = getBucket();
  const langSuffix = locale.toLowerCase().startsWith("es") ? ".es.md" : ".en.md";
  const cacheKey = `${langSuffix}:${slug}`;
  if (bucket.helpDetails.has(cacheKey)) return bucket.helpDetails.get(cacheKey)!;

  const helpDir = path.join(bucket.root, "help");
  const file = `${slug}${langSuffix}`;
  const full = path.join(helpDir, file);
  if (!existsSync(full)) {
    bucket.helpDetails.set(cacheKey, null);
    return null;
  }
  const md = readCachedFile(bucket, full);
  const title = extractDocTitle(md, slug);
  const language: DocLanguage = langSuffix === ".es.md" ? "es" : "en";
  const html = markdownToHtml(md);
  const detail: DocDetail = {
    id: slug,
    baseId: slug,
    title,
    category: "customer_help",
    source: "help",
    language,
    subfolders: [],
    isFolderIndex: false,
    readingMinutes: estimateReadingMinutes(md),
    pathLabel: `docs/help/${file}`,
    excerpt: makeExcerpt(md),
    markdown: md,
    html,
    headings: extractDocHeadings(md),
    standaloneHtml: wrapStandaloneHtml(title, html, language),
  };
  bucket.helpDetails.set(cacheKey, detail);
  return detail;
}

// ---- Platform Owner / Admin / Partner Documentation Hub (strictly gated on console permissions)

interface RawConsoleEntry {
  id: string;
  absPath: string;
  category: DocCategory;
  source: "vault" | "repo" | "help";
  pathLabel: string;
  ownerOnly?: boolean;
  needsUsage?: boolean;
  needsConfig?: boolean;
  partnerAllowed?: boolean;
}

function classifyVaultPath(rel: string): Pick<RawConsoleEntry, "category" | "ownerOnly" | "needsUsage" | "needsConfig" | "partnerAllowed"> {
  if (rel.startsWith("private/") || rel.includes("platform-licensing") || rel.includes("us-wellness-growth-venture")) {
    return { category: "overview", ownerOnly: true, partnerAllowed: false };
  }
  if (rel.startsWith("financials/")) return { category: "financials", needsUsage: true, partnerAllowed: false };
  if (rel.startsWith("technical/") || rel.startsWith("infrastructure/") || rel.startsWith("ai/") || rel.startsWith("portal/")) {
    return { category: "technical", needsConfig: true, partnerAllowed: false };
  }
  if (rel.startsWith("business/")) return { category: "business", partnerAllowed: true };
  if (rel.startsWith("product/")) return { category: "product", partnerAllowed: true };
  if (rel.startsWith("design/")) return { category: "design", partnerAllowed: true };
  if (rel.startsWith("marketing/")) return { category: "marketing", partnerAllowed: true };
  if (rel.startsWith("operations/") || rel.startsWith("pilots/")) return { category: "operations", partnerAllowed: true };
  if (rel.startsWith("legal/")) return { category: "legal", partnerAllowed: true };
  if (rel === "BACKLOG.md" || rel === "BACKLOG.es.md" || rel === "ACTIVE.md" || rel === "ACTIVE.es.md") {
    return { category: "overview", needsConfig: true, partnerAllowed: false };
  }
  return { category: "overview", partnerAllowed: true };
}

function scanCatalogEntries(docsRoot: string): RawConsoleEntry[] {
  const entries: RawConsoleEntry[] = [];

  // 1. Synced Vault project docs (`docs/project/**.md`)
  const projectDir = path.join(docsRoot, "project");
  for (const rel of walkMarkdown(projectDir)) {
    const rules = classifyVaultPath(rel);
    entries.push({
      id: `project/${rel}`,
      absPath: path.join(projectDir, rel),
      source: "vault",
      pathLabel: `docs/project/${rel}`,
      ...rules,
    });
  }

  // 2. Native repo docs (`CHANGELOG.md`, `docs/*.md`, `docs/demos/*.md`, `docs/portal/*.md`)
  const changelogPath = path.resolve(docsRoot, "..", "CHANGELOG.md");
  if (existsSync(changelogPath)) {
    entries.push({
      id: "repo/CHANGELOG.md",
      absPath: changelogPath,
      category: "overview",
      source: "repo",
      pathLabel: "CHANGELOG.md",
      needsConfig: true,
      partnerAllowed: false,
    });
  }

  for (const rel of walkMarkdown(docsRoot)) {
    if (rel.startsWith("project/") || rel.startsWith("help/")) continue;
    const isDemo = rel.startsWith("demos/");
    const isCosts = rel === "costs.md" || rel === "costs.es.md";
    entries.push({
      id: `repo/${rel}`,
      absPath: path.join(docsRoot, rel),
      category: isDemo ? "operations" : isCosts ? "financials" : "technical",
      source: "repo",
      pathLabel: `docs/${rel}`,
      needsUsage: isCosts,
      needsConfig: !isDemo && !isCosts,
      partnerAllowed: isDemo,
    });
  }

  // 3. Customer Help Center guides (preview for staff/partners)
  const helpDir = path.join(docsRoot, "help");
  for (const rel of walkMarkdown(helpDir)) {
    entries.push({
      id: `help/${rel}`,
      absPath: path.join(helpDir, rel),
      category: "customer_help",
      source: "help",
      pathLabel: `docs/help/${rel}`,
      partnerAllowed: true,
    });
  }

  return entries;
}

const CATEGORY_RANK: Record<DocCategory, number> = {
  overview: 0,
  business: 1,
  product: 2,
  design: 3,
  marketing: 4,
  operations: 5,
  legal: 6,
  financials: 7,
  technical: 8,
  customer_help: 9,
};

const OVERVIEW_PRIORITY: Record<string, number> = {
  "project/README.md": 0,
  "project/README.es.md": 0.5,
  "project/ROADMAP.md": 1,
  "project/ROADMAP.es.md": 1.5,
  "project/ACTIVE.md": 2,
  "project/BACKLOG.md": 3,
  "repo/CHANGELOG.md": 4,
};

function getPairedDocId(id: string, visibleIds: ReadonlySet<string>): string | null {
  if (/\.es\.md$/i.test(id)) {
    const enExplicit = id.replace(/\.es\.md$/i, ".en.md");
    if (visibleIds.has(enExplicit)) return enExplicit;
    const enPlain = id.replace(/\.es\.md$/i, ".md");
    if (visibleIds.has(enPlain)) return enPlain;
    return null;
  }
  if (/\.en\.md$/i.test(id)) {
    const esSibling = id.replace(/\.en\.md$/i, ".es.md");
    return visibleIds.has(esSibling) ? esSibling : null;
  }
  if (/\.md$/i.test(id)) {
    const esSibling = id.replace(/\.md$/i, ".es.md");
    return visibleIds.has(esSibling) ? esSibling : null;
  }
  return null;
}

function sortKey(entry: RawConsoleEntry): [number, number, number, string] {
  const catRank = CATEGORY_RANK[entry.category];
  if (entry.category === "overview") {
    return [catRank, OVERVIEW_PRIORITY[entry.id] ?? 10, 0, entry.id];
  }
  const parts = entry.id.split("/");
  const baseName = (parts.at(-1) ?? "").replace(/\.(en|es)\.md$/i, ".md");
  const isDomainReadme = parts.length === 3 && baseName === "README.md";
  const isSubReadme = baseName === "README.md";
  const rank = isDomainReadme ? 0 : isSubReadme ? 1 : 2;
  return [catRank, rank, parts.length, entry.id];
}

function compareEntries(a: RawConsoleEntry, b: RawConsoleEntry): number {
  const ka = sortKey(a);
  const kb = sortKey(b);
  if (ka[0] !== kb[0]) return ka[0] - kb[0];
  if (ka[1] !== kb[1]) return ka[1] - kb[1];
  if (ka[2] !== kb[2]) return ka[2] - kb[2];
  return ka[3].localeCompare(kb[3]);
}

function canSeeEntry(entry: RawConsoleEntry, role: PlatformRole, perms: readonly PlatformPermission[]): boolean {
  if (role === "platform_owner") return true;
  if (entry.ownerOnly) return false;
  if (role === "partner") return Boolean(entry.partnerAllowed);
  if (entry.needsUsage && !perms.includes("usage:read")) return false;
  if (entry.needsConfig && !perms.includes("config:read") && role !== "developer") return false;
  return true;
}

export function listConsoleDocs(role: PlatformRole, perms: readonly PlatformPermission[]): DocMeta[] {
  const bucket = getBucket();
  const rKey = roleCacheKey(role, perms);
  const cached = bucket.consoleLists.get(rKey);
  if (cached) return cached;

  const visible = bucket.entries.filter((e) => canSeeEntry(e, role, perms)).sort(compareEntries);
  const visibleIds = new Set(visible.map((e) => e.id));
  const entryById = new Map(visible.map((e) => [e.id, e]));
  const list = visible.map((e) => {
    const md = readCachedFile(bucket, e.absPath);
    const language = detectDocLanguage(e.pathLabel, md);
    const pairedDocId = getPairedDocId(e.id, visibleIds);
    const { subfolders, isFolderIndex } = computeDocTreeMeta(e.id, e.category);
    return {
      id: e.id,
      baseId: toBaseDocId(e.id),
      title: extractDocTitle(md, path.basename(e.pathLabel, ".md")),
      category: e.category,
      source: e.source,
      language,
      pairedDocId,
      translationStatus: getTranslationStatus(bucket, e, language, md, pairedDocId, entryById),
      subfolders,
      isFolderIndex,
      readingMinutes: estimateReadingMinutes(md),
      pathLabel: e.pathLabel,
      excerpt: makeExcerpt(md),
    };
  });
  bucket.consoleLists.set(rKey, list);
  return list;
}

export function readConsoleDoc(docId: string, role: PlatformRole, perms: readonly PlatformPermission[]): DocDetail | null {
  const bucket = getBucket();
  const rKey = roleCacheKey(role, perms);
  const cacheKey = `${rKey}:${docId}`;
  if (bucket.consoleDetails.has(cacheKey)) return bucket.consoleDetails.get(cacheKey)!;

  const visible = bucket.entries.filter((e) => canSeeEntry(e, role, perms));
  const visibleIds = new Set(visible.map((e) => e.id));
  const entryById = new Map(visible.map((e) => [e.id, e]));
  const entry = entryById.get(docId);
  if (!entry) {
    bucket.consoleDetails.set(cacheKey, null);
    return null;
  }

  const md = readCachedFile(bucket, entry.absPath);
  const title = extractDocTitle(md, path.basename(entry.pathLabel, ".md"));
  const language = detectDocLanguage(entry.pathLabel, md);
  const pairedDocId = getPairedDocId(entry.id, visibleIds);
  const currentDir = path.posix.dirname(entry.id);

  const html = markdownToHtml(md, {
    resolveLink: (href) => {
      const [filePart, hashPart] = href.split("#");
      if (!filePart || !filePart.endsWith(".md")) return null;
      const resolved = path.posix.normalize(path.posix.join(currentDir, filePart));
      const esPreferred = language === "es" && !/\.es\.md$/i.test(resolved) ? resolved.replace(/\.md$/i, ".es.md") : null;
      const target = esPreferred && visibleIds.has(esPreferred) ? esPreferred : visibleIds.has(resolved) ? resolved : null;
      if (!target) return null;
      return `/console/docs?doc=${encodeURIComponent(target)}${hashPart ? `#${hashPart}` : ""}`;
    },
  });

  const { subfolders, isFolderIndex } = computeDocTreeMeta(entry.id, entry.category);
  const detail: DocDetail = {
    id: entry.id,
    baseId: toBaseDocId(entry.id),
    title,
    category: entry.category,
    source: entry.source,
    language,
    pairedDocId,
    translationStatus: getTranslationStatus(bucket, entry, language, md, pairedDocId, entryById),
    subfolders,
    isFolderIndex,
    readingMinutes: estimateReadingMinutes(md),
    pathLabel: entry.pathLabel,
    excerpt: makeExcerpt(md),
    markdown: md,
    html,
    headings: extractDocHeadings(md),
    standaloneHtml: wrapStandaloneHtml(title, html, language),
  };
  bucket.consoleDetails.set(cacheKey, detail);
  return detail;
}
