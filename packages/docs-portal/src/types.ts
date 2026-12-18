// Reusable contracts for the embedded Docs Portal: catalog entries, feature customization, and comments adapter.

export type DocLanguage = "en" | "es";
export type DocTranslationStatus = "fresh" | "stale" | "manual";
export type DocLanguageFilter = DocLanguage | "all";

export interface DocHeadingAnchor {
  id: string;
  level: 2 | 3;
  text: string;
}

export interface DocMeta<TCategory extends string = string, TSource extends string = string> {
  id: string;
  baseId: string;
  title: string;
  category: TCategory;
  source: TSource;
  language: DocLanguage;
  pairedDocId?: string | null;
  translationStatus?: DocTranslationStatus | null;
  subfolders: string[];
  isFolderIndex: boolean;
  readingMinutes: number;
  pathLabel: string;
  excerpt: string;
}

export interface DocDetail<TCategory extends string = string, TSource extends string = string>
  extends DocMeta<TCategory, TSource> {
  markdown: string;
  html: string;
  headings: DocHeadingAnchor[];
  standaloneHtml: string;
}

/** Lean wire payload sent to the browser (standalone HTML is wrapped lazily on Export HTML click). */
export type DocWireDetail<TCategory extends string = string, TSource extends string = string> = Omit<
  DocDetail<TCategory, TSource>,
  "standaloneHtml"
>;

export function toWireDoc<TCategory extends string, TSource extends string>(
  doc: DocDetail<TCategory, TSource> | null,
): DocWireDetail<TCategory, TSource> | null {
  if (!doc) return null;
  const { standaloneHtml: _omitted, ...wire } = doc;
  return wire;
}

/** Feature flags allowing each host app to customize what controls the embedded Docs Portal shows. */
export interface DocsPortalFeatures {
  comments: boolean;
  languageFilter: boolean;
  fallbackToCanonical: boolean;
  staleDetection: boolean;
  domainFilters: boolean;
  markdownToggle: boolean;
  copyMarkdown: boolean;
  exportHtml: boolean;
  print: boolean;
}

export const DEFAULT_DOCS_PORTAL_FEATURES: DocsPortalFeatures = {
  comments: true,
  languageFilter: true,
  fallbackToCanonical: true,
  staleDetection: true,
  domainFilters: true,
  markdownToggle: true,
  copyMarkdown: true,
  exportHtml: true,
  print: true,
};

export interface DocsPortalUiConfig<TCategory extends string = string> {
  /** Ordered list of categories/domains rendered in the sidebar and filter chips. */
  categories: readonly TCategory[];
  /** Categories that start collapsed in the sidebar by default. */
  defaultCollapsed?: Partial<Record<TCategory, boolean>>;
  /** Feature flags controlling embedded portal capabilities. */
  features: DocsPortalFeatures;
}

// ---- Pluggable Comments & Questions adapter contract

export type DocCommentKind = "question" | "comment";
export type DocCommentStatus = "open" | "resolved";

export interface DocCommentReply {
  id: string;
  commentId: string;
  body: string;
  authorEmail: string;
  authorName: string;
  authorRole: string;
  createdAt: string;
}

export interface DocCommentThread {
  id: string;
  docKey: string;
  sourceDocId: string;
  kind: DocCommentKind;
  sectionRef: string | null;
  body: string;
  authorEmail: string;
  authorName: string;
  authorRole: string;
  status: DocCommentStatus;
  resolutionNote: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  replies: DocCommentReply[];
}

export interface DocCommentSummary {
  open: number;
  openQuestions: number;
}

export interface DocCommentMeta {
  id: string;
  docKey: string;
  sourceDocId: string;
  authorEmail: string;
  status: DocCommentStatus;
}

/** Storage-agnostic interface so any host app can plug in Postgres, SQLite, or disable comments. */
export interface DocCommentsAdapter {
  listThreads(docKey: string): Promise<DocCommentThread[]>;
  listOpenCounts(allowedDocKeys: readonly string[]): Promise<Record<string, DocCommentSummary>>;
  getMeta(commentId: string): Promise<DocCommentMeta | null>;
  createThread(input: {
    docKey: string;
    sourceDocId: string;
    kind: DocCommentKind;
    sectionRef?: string | null;
    body: string;
    authorEmail: string;
    authorName: string;
    authorRole: string;
  }): Promise<DocCommentThread>;
  addReply(input: {
    commentId: string;
    body: string;
    authorEmail: string;
    authorName: string;
    authorRole: string;
  }): Promise<DocCommentReply>;
  setStatus(input: {
    commentId: string;
    status: DocCommentStatus;
    resolutionNote?: string | null;
    actorEmail: string;
  }): Promise<{
    id: string;
    status: DocCommentStatus;
    resolutionNote: string | null;
    resolvedBy: string | null;
    resolvedAt: string | null;
  }>;
  deleteThread(commentId: string): Promise<boolean>;
}
