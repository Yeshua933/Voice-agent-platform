// Voice Agent Platform customization for the reusable `@vap/docs-portal` engine.
// Any other app embedding `@vap/docs-portal` only needs its own file like this one.
import { DEFAULT_DOCS_PORTAL_FEATURES, type DocsPortalUiConfig } from "@vap/docs-portal";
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

export type DocSource = "vault" | "repo" | "help";

export const VOICE_AGENT_DOC_CATEGORIES: readonly DocCategory[] = [
  "overview",
  "business",
  "product",
  "design",
  "marketing",
  "operations",
  "legal",
  "financials",
  "technical",
  "customer_help",
];

export const VOICE_AGENT_CONSOLE_UI_CONFIG: DocsPortalUiConfig<DocCategory> = {
  categories: VOICE_AGENT_DOC_CATEGORIES,
  defaultCollapsed: { customer_help: true },
  features: { ...DEFAULT_DOCS_PORTAL_FEATURES },
};

export const VOICE_AGENT_HELP_UI_CONFIG: DocsPortalUiConfig<DocCategory> = {
  categories: ["customer_help"],
  features: {
    ...DEFAULT_DOCS_PORTAL_FEATURES,
    comments: false,
    languageFilter: false,
    fallbackToCanonical: false,
    staleDetection: false,
    domainFilters: false,
  },
};

export const VOICE_AGENT_OVERVIEW_PRIORITY: Readonly<Record<string, number>> = {
  "project/README.md": 0,
  "project/README.es.md": 0.5,
  "project/ROADMAP.md": 1,
  "project/ROADMAP.es.md": 1.5,
  "project/ACTIVE.md": 2,
  "project/BACKLOG.md": 3,
  "repo/CHANGELOG.md": 4,
};

export interface VoiceAgentDocAccessMeta extends Record<string, unknown> {
  ownerOnly?: boolean;
  needsUsage?: boolean;
  needsConfig?: boolean;
  partnerAllowed?: boolean;
}

export interface VoiceAgentDocViewer {
  role: PlatformRole;
  permissions: readonly PlatformPermission[];
}

export function classifyVoiceAgentVaultPath(rel: string): {
  category: DocCategory;
  meta: VoiceAgentDocAccessMeta;
} {
  if (rel.startsWith("private/") || rel.includes("platform-licensing") || rel.includes("us-wellness-growth-venture")) {
    return { category: "overview", meta: { ownerOnly: true, partnerAllowed: false } };
  }
  if (rel.startsWith("financials/")) {
    return { category: "financials", meta: { needsUsage: true, partnerAllowed: false } };
  }
  if (
    rel.startsWith("technical/") ||
    rel.startsWith("infrastructure/") ||
    rel.startsWith("ai/") ||
    rel.startsWith("portal/")
  ) {
    return { category: "technical", meta: { needsConfig: true, partnerAllowed: false } };
  }
  if (rel.startsWith("business/")) return { category: "business", meta: { partnerAllowed: true } };
  if (rel.startsWith("product/")) return { category: "product", meta: { partnerAllowed: true } };
  if (rel.startsWith("design/")) return { category: "design", meta: { partnerAllowed: true } };
  if (rel.startsWith("marketing/")) return { category: "marketing", meta: { partnerAllowed: true } };
  if (rel.startsWith("operations/") || rel.startsWith("pilots/")) {
    return { category: "operations", meta: { partnerAllowed: true } };
  }
  if (rel.startsWith("legal/")) return { category: "legal", meta: { partnerAllowed: true } };
  if (rel === "BACKLOG.md" || rel === "BACKLOG.es.md" || rel === "ACTIVE.md" || rel === "ACTIVE.es.md") {
    return { category: "overview", meta: { needsConfig: true, partnerAllowed: false } };
  }
  return { category: "overview", meta: { partnerAllowed: true } };
}

export function canSeeVoiceAgentDoc(
  meta: VoiceAgentDocAccessMeta | undefined,
  viewer: VoiceAgentDocViewer,
): boolean {
  if (viewer.role === "platform_owner") return true;
  if (meta?.ownerOnly) return false;
  if (viewer.role === "partner") return Boolean(meta?.partnerAllowed);
  if (meta?.needsUsage && !viewer.permissions.includes("usage:read")) return false;
  if (meta?.needsConfig && !viewer.permissions.includes("config:read") && viewer.role !== "developer") return false;
  return true;
}

export function voiceAgentViewerCacheKey(viewer: VoiceAgentDocViewer): string {
  if (viewer.role === "platform_owner") return "platform_owner";
  if (viewer.role === "partner") return "partner";
  const usage = viewer.permissions.includes("usage:read") ? "u" : "";
  const cfg = viewer.permissions.includes("config:read") || viewer.role === "developer" ? "c" : "";
  return `${viewer.role}:${usage}${cfg}`;
}
