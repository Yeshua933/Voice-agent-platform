// Reusable Node server engine for embedded Docs Portals: process-level caching,
// SHA-256 translation freshness tracking, relative bilingual link rewriting, and pluggable RBAC.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { extractDocHeadingAnchors, extractDocTitle, markdownToHtml, wrapStandaloneHtml } from "@vap/context";
import { canonicalDocKey, detectDocLanguage, getPairedDocId, makeDocExcerpt, parseFrontmatter } from "./i18n.js";
import type { DocDetail, DocLanguage, DocMeta, DocTranslationStatus } from "./types.js";

export * from "./index.js";

function estimateReadingMinutes(markdown: string): number {
  const { body } = parseFrontmatter(markdown);
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

function computeDocTreeMeta(id: string, category: string): { subfolders: string[]; isFolderIndex: boolean } {
  const parts = id.split("/").filter(Boolean);
  const fileName = parts.at(-1) ?? "";
  const canonicalFile = fileName.replace(/\.(en|es)\.md$/i, ".md");
  const isFolderIndex = canonicalFile.toLowerCase() === "readme.md";
  // Strip leading source prefix (`project`, `repo`, `help`, etc.) and filename.
  let dirs = parts.length >= 2 ? parts.slice(1, -1) : [];
  // Strip top-level domain folder when it matches the doc's category (e.g. `project/operations/pilots/...` -> `["pilots"]`).
  if (dirs.length > 0 && dirs[0] === category) {
    dirs = dirs.slice(1);
  }
  return { subfolders: dirs, isFolderIndex };
}

/** Compute the 8-char SHA-256 content hash matching `docs-hub` and `scripts/translate-docs.mjs`. */
export function computeDocSourceHash(markdown: string): string {
  const { body } = parseFrontmatter(markdown);
  const normalized = body.replace(/\r\n/g, "\n").trim();
  return createHash("sha256").update(normalized, "utf8").digest("hex").slice(0, 8);
}

/** Recursively walk a directory and return sorted POSIX relative paths of `.md` files. */
export function walkMarkdown(root: string, prefix = ""): string[] {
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

export interface RawCatalogEntry<
  TCategory extends string = string,
  TSource extends string = string,
  TMeta extends Record<string, unknown> = Record<string, unknown>,
> {
  id: string;
  absPath: string;
  category: TCategory;
  source: TSource;
  pathLabel: string;
  meta?: TMeta;
}

export interface DocsCatalogConfig<
  TCategory extends string,
  TSource extends string,
  TViewer,
  TMeta extends Record<string, unknown> = Record<string, unknown>,
> {
  /** Resolves the root directory containing the app's Markdown documentation. */
  locateRoot: () => string;
  /** Scans and classifies all Markdown files under `root` into raw catalog entries. */
  scanEntries: (root: string) => RawCatalogEntry<TCategory, TSource, TMeta>[];
  /** Ordered list of categories defining sidebar sort rank. */
  categories: readonly TCategory[];
  /** Optional category that uses `overviewPriority` ordering before alphabetical sorting. */
  overviewCategory?: TCategory;
  /** Optional priority map (lower runs first) for entries inside `overviewCategory`. */
  overviewPriority?: Readonly<Record<string, number>>;
  /** Pluggable RBAC predicate controlling whether `viewer` may see `entry`. */
  canSeeEntry: (entry: RawCatalogEntry<TCategory, TSource, TMeta>, viewer: TViewer) => boolean;
  /** Stable cache key for `viewer`'s permission bucket (e.g. `"platform_owner"`, `"partner"`, `"public"`). */
  viewerCacheKey: (viewer: TViewer) => string;
  /** Builds internal links for relative `.md` references (defaults to `/console/docs?doc=...`). */
  docHref?: (docId: string, hash?: string) => string;
  /** Sources exempt from `source_hash` stale-translation checking (e.g. manually paired help guides). */
  skipTranslationCheckSources?: readonly TSource[];
  /** Cache TTL in non-production environments (defaults to 3,000 ms; immutable in production). */
  devCacheTtlMs?: number;
}

export interface DocsCatalogEngine<TCategory extends string, TSource extends string, TViewer> {
  listDocs(viewer: TViewer): DocMeta<TCategory, TSource>[];
  readDoc(docId: string, viewer: TViewer): DocDetail<TCategory, TSource> | null;
  canAccessDoc(docId: string, viewer: TViewer): boolean;
  canAccessDocKey(docKey: string, viewer: TViewer): boolean;
  clearCache(): void;
}

export function createDocsCatalog<
  TCategory extends string,
  TSource extends string,
  TViewer,
  TMeta extends Record<string, unknown> = Record<string, unknown>,
>(config: DocsCatalogConfig<TCategory, TSource, TViewer, TMeta>): DocsCatalogEngine<TCategory, TSource, TViewer> {
  const categoryRank = new Map<TCategory, number>(config.categories.map((c, idx) => [c, idx]));
  const skipSources = new Set<TSource>(config.skipTranslationCheckSources ?? []);
  const devTtl = config.devCacheTtlMs ?? 3_000;
  const buildHref =
    config.docHref ??
    ((target: string, hash?: string) => `/console/docs?doc=${encodeURIComponent(target)}${hash ? `#${hash}` : ""}`);

  interface CacheBucket {
    root: string;
    builtAt: number;
    entries: RawCatalogEntry<TCategory, TSource, TMeta>[];
    fileText: Map<string, string>;
    sourceHashes: Map<string, string>;
    lists: Map<string, DocMeta<TCategory, TSource>[]>;
    details: Map<string, DocDetail<TCategory, TSource> | null>;
  }

  let bucket: CacheBucket | null = null;

  function getBucket(): CacheBucket {
    const root = config.locateRoot();
    const isProd = process.env.NODE_ENV === "production";
    if (bucket && bucket.root === root && (isProd || Date.now() - bucket.builtAt < devTtl)) {
      return bucket;
    }
    bucket = {
      root,
      builtAt: Date.now(),
      entries: config.scanEntries(root),
      fileText: new Map(),
      sourceHashes: new Map(),
      lists: new Map(),
      details: new Map(),
    };
    return bucket;
  }

  function readCached(b: CacheBucket, absPath: string): string {
    let md = b.fileText.get(absPath);
    if (md === undefined) {
      md = readFileSync(absPath, "utf8");
      b.fileText.set(absPath, md);
    }
    return md;
  }

  function cachedHash(b: CacheBucket, absPath: string): string {
    let h = b.sourceHashes.get(absPath);
    if (h === undefined) {
      h = computeDocSourceHash(readCached(b, absPath));
      b.sourceHashes.set(absPath, h);
    }
    return h;
  }

  function translationStatus(
    b: CacheBucket,
    entry: RawCatalogEntry<TCategory, TSource, TMeta>,
    language: DocLanguage,
    md: string,
    pairedDocId: string | null,
    entryById: ReadonlyMap<string, RawCatalogEntry<TCategory, TSource, TMeta>>,
  ): DocTranslationStatus | null {
    if (language !== "es" || skipSources.has(entry.source) || !pairedDocId) return null;
    const { meta } = parseFrontmatter(md);
    if ((meta.translation ?? "").toLowerCase() === "manual") return "manual";
    const sourceEntry = entryById.get(pairedDocId);
    if (!sourceEntry) return null;
    const expectedHash = cachedHash(b, sourceEntry.absPath);
    const recordedHash = (meta.source_hash ?? "").trim();
    return recordedHash && recordedHash === expectedHash ? "fresh" : "stale";
  }

  function sortKey(entry: RawCatalogEntry<TCategory, TSource, TMeta>): [number, number, number, string] {
    const catRank = categoryRank.get(entry.category) ?? config.categories.length;
    if (config.overviewCategory && entry.category === config.overviewCategory && config.overviewPriority) {
      return [catRank, config.overviewPriority[entry.id] ?? 10, 0, entry.id];
    }
    const parts = entry.id.split("/");
    const baseName = (parts.at(-1) ?? "").replace(/\.(en|es)\.md$/i, ".md");
    const isDomainReadme = parts.length === 3 && baseName === "README.md";
    const isSubReadme = baseName === "README.md";
    const rank = isDomainReadme ? 0 : isSubReadme ? 1 : 2;
    return [catRank, rank, parts.length, entry.id];
  }

  function compareEntries(
    a: RawCatalogEntry<TCategory, TSource, TMeta>,
    b: RawCatalogEntry<TCategory, TSource, TMeta>,
  ): number {
    const ka = sortKey(a);
    const kb = sortKey(b);
    if (ka[0] !== kb[0]) return ka[0] - kb[0];
    if (ka[1] !== kb[1]) return ka[1] - kb[1];
    if (ka[2] !== kb[2]) return ka[2] - kb[2];
    return ka[3].localeCompare(kb[3]);
  }

  function listDocs(viewer: TViewer): DocMeta<TCategory, TSource>[] {
    const b = getBucket();
    const vKey = config.viewerCacheKey(viewer);
    const cached = b.lists.get(vKey);
    if (cached) return cached;

    const visible = b.entries.filter((e) => config.canSeeEntry(e, viewer)).sort(compareEntries);
    const visibleIds = new Set(visible.map((e) => e.id));
    const entryById = new Map(visible.map((e) => [e.id, e]));

    const list = visible.map((e) => {
      const md = readCached(b, e.absPath);
      const language = detectDocLanguage(e.pathLabel, md);
      const pairedDocId = getPairedDocId(e.id, visibleIds);
      const { subfolders, isFolderIndex } = computeDocTreeMeta(e.id, e.category);
      return {
        id: e.id,
        baseId: canonicalDocKey(e.id),
        title: extractDocTitle(md, path.basename(e.pathLabel, ".md")),
        category: e.category,
        source: e.source,
        language,
        pairedDocId,
        translationStatus: translationStatus(b, e, language, md, pairedDocId, entryById),
        subfolders,
        isFolderIndex,
        readingMinutes: estimateReadingMinutes(md),
        pathLabel: e.pathLabel,
        excerpt: makeDocExcerpt(md),
      };
    });

    b.lists.set(vKey, list);
    return list;
  }

  function readDoc(docId: string, viewer: TViewer): DocDetail<TCategory, TSource> | null {
    const b = getBucket();
    const vKey = config.viewerCacheKey(viewer);
    const cacheKey = `${vKey}:${docId}`;
    if (b.details.has(cacheKey)) return b.details.get(cacheKey)!;

    const visible = b.entries.filter((e) => config.canSeeEntry(e, viewer));
    const visibleIds = new Set(visible.map((e) => e.id));
    const entryById = new Map(visible.map((e) => [e.id, e]));
    const entry = entryById.get(docId);
    if (!entry) {
      b.details.set(cacheKey, null);
      return null;
    }

    const md = readCached(b, entry.absPath);
    const title = extractDocTitle(md, path.basename(entry.pathLabel, ".md"));
    const language = detectDocLanguage(entry.pathLabel, md);
    const pairedDocId = getPairedDocId(entry.id, visibleIds);
    const currentDir = path.posix.dirname(entry.id);

    const html = markdownToHtml(md, {
      resolveLink: (href) => {
        const [filePart, hashPart] = href.split("#");
        if (!filePart || !filePart.endsWith(".md")) return null;
        const resolved = path.posix.normalize(path.posix.join(currentDir, filePart));
        const esPreferred =
          language === "es" && !/\.es\.md$/i.test(resolved) ? resolved.replace(/\.md$/i, ".es.md") : null;
        const target =
          esPreferred && visibleIds.has(esPreferred)
            ? esPreferred
            : visibleIds.has(resolved)
              ? resolved
              : null;
        if (!target) return null;
        return buildHref(target, hashPart);
      },
    });

    const { subfolders, isFolderIndex } = computeDocTreeMeta(entry.id, entry.category);
    const detail: DocDetail<TCategory, TSource> = {
      id: entry.id,
      baseId: canonicalDocKey(entry.id),
      title,
      category: entry.category,
      source: entry.source,
      language,
      pairedDocId,
      translationStatus: translationStatus(b, entry, language, md, pairedDocId, entryById),
      subfolders,
      isFolderIndex,
      readingMinutes: estimateReadingMinutes(md),
      pathLabel: entry.pathLabel,
      excerpt: makeDocExcerpt(md),
      markdown: md,
      html,
      headings: extractDocHeadingAnchors(md),
      standaloneHtml: wrapStandaloneHtml(title, html, language),
    };
    b.details.set(cacheKey, detail);
    return detail;
  }

  return {
    listDocs,
    readDoc,
    canAccessDoc(docId: string, viewer: TViewer): boolean {
      return listDocs(viewer).some((d) => d.id === docId);
    },
    canAccessDocKey(docKey: string, viewer: TViewer): boolean {
      return listDocs(viewer).some((d) => canonicalDocKey(d.id) === docKey);
    },
    clearCache() {
      bucket = null;
    },
  };
}

// ---- Reusable strictly-jailed Help Center loader (e.g. `docs/help/*.en.md` and `*.es.md`)

export interface HelpCenterConfig<TCategory extends string, TSource extends string> {
  locateHelpDir: () => string;
  category: TCategory;
  source: TSource;
  pathPrefix?: string;
  devCacheTtlMs?: number;
}

export interface HelpCenterEngine<TCategory extends string, TSource extends string> {
  listGuides(locale: string): DocMeta<TCategory, TSource>[];
  readGuide(slug: string, locale: string): DocDetail<TCategory, TSource> | null;
  clearCache(): void;
}

export function createHelpCenter<TCategory extends string, TSource extends string>(
  config: HelpCenterConfig<TCategory, TSource>,
): HelpCenterEngine<TCategory, TSource> {
  const devTtl = config.devCacheTtlMs ?? 3_000;
  const pathPrefix = config.pathPrefix ?? "docs/help";

  interface HelpBucket {
    dir: string;
    builtAt: number;
    fileText: Map<string, string>;
    lists: Map<string, DocMeta<TCategory, TSource>[]>;
    details: Map<string, DocDetail<TCategory, TSource> | null>;
  }

  let bucket: HelpBucket | null = null;

  function getBucket(): HelpBucket {
    const dir = config.locateHelpDir();
    const isProd = process.env.NODE_ENV === "production";
    if (bucket && bucket.dir === dir && (isProd || Date.now() - bucket.builtAt < devTtl)) {
      return bucket;
    }
    bucket = {
      dir,
      builtAt: Date.now(),
      fileText: new Map(),
      lists: new Map(),
      details: new Map(),
    };
    return bucket;
  }

  function readCached(b: HelpBucket, absPath: string): string {
    let md = b.fileText.get(absPath);
    if (md === undefined) {
      md = readFileSync(absPath, "utf8");
      b.fileText.set(absPath, md);
    }
    return md;
  }

  return {
    listGuides(locale: string): DocMeta<TCategory, TSource>[] {
      const b = getBucket();
      const langSuffix = locale.toLowerCase().startsWith("es") ? ".es.md" : ".en.md";
      const cached = b.lists.get(langSuffix);
      if (cached) return cached;

      const files = walkMarkdown(b.dir).filter((f) => f.endsWith(langSuffix));
      const language: DocLanguage = langSuffix === ".es.md" ? "es" : "en";
      const list = files.map((file) => {
        const md = readCached(b, path.join(b.dir, file));
        const slug = file.slice(0, -langSuffix.length);
        return {
          id: slug,
          baseId: slug,
          title: extractDocTitle(md, slug),
          category: config.category,
          source: config.source,
          language,
          subfolders: [],
          isFolderIndex: false,
          readingMinutes: estimateReadingMinutes(md),
          pathLabel: `${pathPrefix}/${file}`,
          excerpt: makeDocExcerpt(md),
        };
      });
      b.lists.set(langSuffix, list);
      return list;
    },

    readGuide(slug: string, locale: string): DocDetail<TCategory, TSource> | null {
      if (!/^[a-z0-9-]+$/i.test(slug)) return null;
      const b = getBucket();
      const langSuffix = locale.toLowerCase().startsWith("es") ? ".es.md" : ".en.md";
      const cacheKey = `${langSuffix}:${slug}`;
      if (b.details.has(cacheKey)) return b.details.get(cacheKey)!;

      const file = `${slug}${langSuffix}`;
      const full = path.join(b.dir, file);
      if (!existsSync(full)) {
        b.details.set(cacheKey, null);
        return null;
      }
      const md = readCached(b, full);
      const title = extractDocTitle(md, slug);
      const language: DocLanguage = langSuffix === ".es.md" ? "es" : "en";
      const html = markdownToHtml(md);
      const detail: DocDetail<TCategory, TSource> = {
        id: slug,
        baseId: slug,
        title,
        category: config.category,
        source: config.source,
        language,
        subfolders: [],
        isFolderIndex: false,
        readingMinutes: estimateReadingMinutes(md),
        pathLabel: `${pathPrefix}/${file}`,
        excerpt: makeDocExcerpt(md),
        markdown: md,
        html,
        headings: extractDocHeadingAnchors(md),
        standaloneHtml: wrapStandaloneHtml(title, html, language),
      };
      b.details.set(cacheKey, detail);
      return detail;
    },

    clearCache() {
      bucket = null;
    },
  };
}
