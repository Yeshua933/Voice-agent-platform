// Voice Agent Platform server-side docs facade powered by the reusable `@vap/docs-portal/server` engine.
// Customer Help Center reads ONLY `docs/help/`; Admin Console Docs reads `docs/project/` + repo `docs/`.
import { existsSync } from "node:fs";
import path from "node:path";
import {
  computeDocSourceHash,
  createDocsCatalog,
  createHelpCenter,
  toWireDoc,
  walkMarkdown,
  type DocDetail as BaseDocDetail,
  type DocLanguage,
  type DocMeta as BaseDocMeta,
  type DocTranslationStatus,
  type DocWireDetail as BaseDocWireDetail,
  type RawCatalogEntry,
} from "@vap/docs-portal/server";
import {
  canSeeVoiceAgentDoc,
  classifyVoiceAgentVaultPath,
  VOICE_AGENT_DOC_CATEGORIES,
  VOICE_AGENT_OVERVIEW_PRIORITY,
  voiceAgentViewerCacheKey,
  type DocCategory,
  type DocSource,
  type VoiceAgentDocAccessMeta,
  type VoiceAgentDocViewer,
} from "../config/docs-portal.config";
import type { PlatformPermission, PlatformRole } from "../lib/access";

export type { DocCategory, DocLanguage, DocSource, DocTranslationStatus };
export type DocMeta = BaseDocMeta<DocCategory, DocSource>;
export type DocDetail = BaseDocDetail<DocCategory, DocSource>;
export type DocWireDetail = BaseDocWireDetail<DocCategory, DocSource>;
export { computeDocSourceHash, toWireDoc };

function locateDocsRoot(): string {
  const candidates = [
    path.resolve(process.cwd(), "docs"),
    path.resolve(process.cwd(), "../../docs"),
    "/app/docs",
  ];
  return candidates.find((p) => existsSync(p)) ?? candidates[0]!;
}

function scanVoiceAgentCatalog(docsRoot: string): RawCatalogEntry<DocCategory, DocSource, VoiceAgentDocAccessMeta>[] {
  const entries: RawCatalogEntry<DocCategory, DocSource, VoiceAgentDocAccessMeta>[] = [];

  // 1. Synced Vault project docs (`docs/project/**.md`)
  const projectDir = path.join(docsRoot, "project");
  for (const rel of walkMarkdown(projectDir)) {
    const { category, meta } = classifyVoiceAgentVaultPath(rel);
    entries.push({
      id: `project/${rel}`,
      absPath: path.join(projectDir, rel),
      category,
      source: "vault",
      pathLabel: `docs/project/${rel}`,
      meta,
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
      meta: { needsConfig: true, partnerAllowed: false },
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
      meta: {
        needsUsage: isCosts,
        needsConfig: !isDemo && !isCosts,
        partnerAllowed: isDemo,
      },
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
      meta: { partnerAllowed: true },
    });
  }

  return entries;
}

export const consoleDocsCatalog = createDocsCatalog<DocCategory, DocSource, VoiceAgentDocViewer, VoiceAgentDocAccessMeta>({
  locateRoot: locateDocsRoot,
  scanEntries: scanVoiceAgentCatalog,
  categories: VOICE_AGENT_DOC_CATEGORIES,
  overviewCategory: "overview",
  overviewPriority: VOICE_AGENT_OVERVIEW_PRIORITY,
  canSeeEntry: (entry, viewer) => canSeeVoiceAgentDoc(entry.meta, viewer),
  viewerCacheKey: voiceAgentViewerCacheKey,
  docHref: (target, hash) => `/console/docs?doc=${encodeURIComponent(target)}${hash ? `#${hash}` : ""}`,
  skipTranslationCheckSources: ["help"],
});

export const customerHelpCenter = createHelpCenter<DocCategory, DocSource>({
  locateHelpDir: () => path.join(locateDocsRoot(), "help"),
  category: "customer_help",
  source: "help",
  pathPrefix: "docs/help",
});

export function clearDocsCache(): void {
  consoleDocsCatalog.clearCache();
  customerHelpCenter.clearCache();
}

export function listHelpDocs(locale: string): DocMeta[] {
  return customerHelpCenter.listGuides(locale);
}

export function readHelpDoc(slug: string, locale: string): DocDetail | null {
  return customerHelpCenter.readGuide(slug, locale);
}

export function listConsoleDocs(role: PlatformRole, perms: readonly PlatformPermission[]): DocMeta[] {
  return consoleDocsCatalog.listDocs({ role, permissions: perms });
}

export function readConsoleDoc(docId: string, role: PlatformRole, perms: readonly PlatformPermission[]): DocDetail | null {
  return consoleDocsCatalog.readDoc(docId, { role, permissions: perms });
}
