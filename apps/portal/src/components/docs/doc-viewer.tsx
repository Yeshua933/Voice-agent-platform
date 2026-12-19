// Mobile-first, reusable Markdown <-> HTML documentation viewer powered by `@vap/docs-portal`.
// Mobile (< lg): document opens immediately above the fold with a compact top Browse + Filters bar
// opening a slide-over drawer. Desktop (>= lg): collapsible sidebar rail, compact Search + Filters
// popover, Core Spine pills, folded domain indexes, nested subfolders, breadcrumbs, reading time,
// sticky "On this page" TOC, Prev/Next navigation, and discussion/open-feedback badges.
import { wrapStandaloneHtml } from "@vap/context";
import {
  buildDocBreadcrumbs,
  buildFolderTree,
  canonicalDocKey,
  countDocsByCategory,
  countFolderDocs,
  DEFAULT_DOCS_PORTAL_FEATURES,
  filterDocs,
  flattenNavOrder,
  folderContainsDoc,
  formatFolderName,
  isLeafFolder,
  pickQuickSpine,
  type DocCommentSummary,
  type DocLanguageFilter,
  type DocSectionTree,
  type DocsPortalUiConfig,
  type FolderNode,
} from "@vap/docs-portal";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Code2,
  Copy,
  Download,
  Eye,
  FileText,
  Folder,
  FolderOpen,
  HelpCircle,
  Info,
  List,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { VOICE_AGENT_CONSOLE_UI_CONFIG, VOICE_AGENT_HELP_UI_CONFIG } from "../../config/docs-portal.config";
import { cn } from "../../lib/utils";
import { docsMessages as m } from "../../messages/docs";
import type { DocCategory, DocMeta, DocSource, DocWireDetail } from "../../server/docs";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { Input } from "../ui/input";
import { toast } from "../ui/toaster";

const SIDEBAR_STORAGE_KEY = "vap.docs.sidebarCollapsed";

function readStoredSidebarCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function DocViewer({
  title,
  subtitle,
  hint,
  docs,
  activeId,
  activeDoc,
  loading,
  fetching = false,
  grouped = false,
  initialLanguage,
  uiConfig,
  commentCounts,
  footer,
  onSelect,
  onPrefetch,
  testId,
}: {
  title: string;
  subtitle: string;
  hint?: string;
  docs: DocMeta[];
  activeId: string | undefined;
  activeDoc: DocWireDetail | null | undefined;
  loading: boolean;
  fetching?: boolean;
  grouped?: boolean;
  initialLanguage?: DocLanguageFilter;
  uiConfig?: DocsPortalUiConfig<DocCategory>;
  commentCounts?: Record<string, DocCommentSummary>;
  footer?: ReactNode;
  onSelect: (id: string) => void;
  onPrefetch?: (id: string) => void;
  testId: string;
}) {
  const resolvedConfig = uiConfig ?? (grouped ? VOICE_AGENT_CONSOLE_UI_CONFIG : VOICE_AGENT_HELP_UI_CONFIG);
  const categoryOrder = resolvedConfig.categories;
  const features = { ...DEFAULT_DOCS_PORTAL_FEATURES, ...resolvedConfig.features };
  const defaultLang: DocLanguageFilter = grouped && features.languageFilter ? (initialLanguage ?? "en") : "all";

  const [query, setQuery] = useState("");
  const [langFilter, setLangFilter] = useState<DocLanguageFilter>(defaultLang);
  const [selectedDomains, setSelectedDomains] = useState<DocCategory[]>([]);
  const [onlyOpenFeedback, setOnlyOpenFeedback] = useState(false);
  const [mode, setMode] = useState<"html" | "markdown">("html");
  const [copied, setCopied] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState<Partial<Record<DocCategory, boolean>>>(
    () => resolvedConfig.defaultCollapsed ?? {},
  );
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readStoredSidebarCollapsed);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileFiltersExpanded, setMobileFiltersExpanded] = useState(false);
  const desktopFiltersRef = useRef<HTMLDivElement | null>(null);

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Ignore private browsing or storage quota errors.
      }
      return next;
    });
  };

  // `[` toggles the collapsible desktop sidebar rail when focus is not in an input.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFiltersOpen(false);
        setMobileNavOpen(false);
        return;
      }
      if (e.key !== "[" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      toggleSidebar();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Close desktop Filters popover on outside click.
  useEffect(() => {
    if (!filtersOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (desktopFiltersRef.current && !desktopFiltersRef.current.contains(e.target as Node)) {
        setFiltersOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [filtersOpen]);

  // Lock body scroll while the mobile navigation drawer is open.
  useEffect(() => {
    if (!mobileNavOpen || typeof document === "undefined") return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileNavOpen]);

  const selectDoc = (id: string) => {
    onSelect(id);
    setMobileNavOpen(false);
  };

  const toggleSection = (cat: DocCategory) => {
    setCollapsedSections((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const toggleFolder = (folderKey: string) => {
    setCollapsedFolders((prev) => ({ ...prev, [folderKey]: !prev[folderKey] }));
  };

  const handleLangChange = (code: DocLanguageFilter) => {
    setLangFilter(code);
    if (code !== "all" && activeDoc && activeDoc.language !== code && activeDoc.pairedDocId) {
      onSelect(activeDoc.pairedDocId);
    }
  };

  const toggleDomain = (cat: DocCategory) => {
    setSelectedDomains((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]));
  };

  const clearFilters = () => {
    setQuery("");
    setSelectedDomains([]);
    setOnlyOpenFeedback(false);
    setLangFilter(defaultLang);
  };

  const useFallback = grouped && features.fallbackToCanonical && langFilter === "es";

  const langCounts = useMemo(() => {
    const en = filterDocs(docs, { language: "en" }).length;
    const es = filterDocs(docs, { language: "es", fallbackToCanonical: grouped && features.fallbackToCanonical }).length;
    const hasEs = docs.some((d) => d.language === "es");
    return { en, es, all: docs.length, hasEs };
  }, [docs, grouped, features.fallbackToCanonical]);

  const domainCounts = useMemo(
    () => countDocsByCategory(docs, langFilter, { fallbackToCanonical: useFallback }),
    [docs, langFilter, useFallback],
  );
  const availableDomains = useMemo(
    () => categoryOrder.filter((cat) => (domainCounts[cat] ?? 0) > 0),
    [categoryOrder, domainCounts],
  );

  const visibleInLanguage = useMemo(
    () => filterDocs(docs, { language: langFilter, fallbackToCanonical: useFallback }),
    [docs, langFilter, useFallback],
  );

  const openFeedbackDocsCount = useMemo(() => {
    if (!features.comments || !commentCounts) return 0;
    return visibleInLanguage.filter((d) => (commentCounts[canonicalDocKey(d.id)]?.open ?? 0) > 0).length;
  }, [commentCounts, features.comments, visibleInLanguage]);

  const filtered = useMemo(() => {
    const base = filterDocs(docs, { query, language: langFilter, categories: selectedDomains, fallbackToCanonical: useFallback });
    if (!onlyOpenFeedback || !commentCounts) return base;
    return base.filter((d) => (commentCounts[canonicalDocKey(d.id)]?.open ?? 0) > 0);
  }, [commentCounts, docs, langFilter, onlyOpenFeedback, query, selectedDomains, useFallback]);

  const hasSearchOrDomain = query.trim().length > 0 || selectedDomains.length > 0 || onlyOpenFeedback;
  const hasNonDefaultLang = grouped && features.languageFilter && langFilter !== defaultLang;
  const hasActiveFilters = hasSearchOrDomain || hasNonDefaultLang;
  const activePopoverFilterCount =
    selectedDomains.length + (hasNonDefaultLang ? 1 : 0) + (onlyOpenFeedback ? 1 : 0);
  const showFiltersControl =
    grouped &&
    ((features.languageFilter && langCounts.hasEs) ||
      (features.domainFilters && availableDomains.length > 1) ||
      (features.comments && (openFeedbackDocsCount > 0 || onlyOpenFeedback)));

  const activeDocFeedback =
    features.comments && activeDoc && commentCounts ? commentCounts[canonicalDocKey(activeDoc.id)] : undefined;

  // Core Spine quick pills pinned at top of sidebar when unfiltered (matching docs-hub).
  const quickSpine = useMemo(() => {
    if (!grouped || hasSearchOrDomain) return [];
    return pickQuickSpine(filtered);
  }, [filtered, grouped, hasSearchOrDomain]);

  const pinnedIds = useMemo(() => new Set(quickSpine.map((item) => item.doc.id)), [quickSpine]);

  const sections = useMemo<DocSectionTree<DocCategory, DocSource>[]>(() => {
    if (!grouped) {
      return [
        {
          category: (categoryOrder[0] ?? "customer_help") as DocCategory,
          items: filtered,
          tree: buildFolderTree(filtered),
        },
      ];
    }
    return categoryOrder
      .map((cat) => {
        const catItems = filtered.filter((d) => d.category === cat && !(cat === "overview" && pinnedIds.has(d.id)));
        return {
          category: cat,
          items: catItems,
          tree: buildFolderTree(catItems),
        };
      })
      .filter((s) => s.items.length > 0);
  }, [categoryOrder, filtered, grouped, pinnedIds]);

  // Flat ordered doc list for Prev / Next pagination footer.
  const navOrder = useMemo(() => flattenNavOrder(quickSpine, sections), [quickSpine, sections]);
  const { prevDoc, nextDoc } = useMemo(() => {
    if (!activeId) return { prevDoc: null, nextDoc: null };
    const idx = navOrder.findIndex((d) => d.id === activeId);
    if (idx === -1) return { prevDoc: null, nextDoc: null };
    return {
      prevDoc: idx > 0 ? navOrder[idx - 1]! : null,
      nextDoc: idx < navOrder.length - 1 ? navOrder[idx + 1]! : null,
    };
  }, [activeId, navOrder]);

  // Clickable breadcrumbs for the active document.
  const breadcrumbs = useMemo(() => {
    if (!activeDoc) return [];
    return buildDocBreadcrumbs(activeDoc, visibleInLanguage, m.categories[activeDoc.category]);
  }, [activeDoc, visibleInLanguage]);

  const showToc = mode === "html" && Boolean(activeDoc && activeDoc.headings.length >= 2);

  const copyMarkdown = async () => {
    if (!activeDoc) return;
    try {
      await navigator.clipboard.writeText(activeDoc.markdown);
      setCopied(true);
      toast.success(m.copied);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Clipboard copy unavailable");
    }
  };

  const exportHtml = () => {
    if (!activeDoc) return;
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : undefined;
      const standalone = wrapStandaloneHtml(activeDoc.title, activeDoc.html, activeDoc.language, { baseOrigin: origin });
      const blob = new Blob(["\uFEFF", standalone], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const baseName = activeDoc.id.replace(/\.md$/i, "");
      const safeName = baseName.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "") || "document";
      a.href = url;
      a.download = `${safeName}.html`;
      a.rel = "noopener";
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast.success(m.exported);
    } catch {
      toast.error("HTML export unavailable");
    }
  };

  const renderFeedbackBadge = (doc: DocMeta) => {
    if (!features.comments || !commentCounts) return null;
    const feedback = commentCounts[canonicalDocKey(doc.id)];
    if (!feedback || feedback.open <= 0) return null;
    return (
      <span
        className={cn(
          "mt-0.5 inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-medium tabular-nums",
          feedback.openQuestions > 0
            ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
            : "bg-primary/10 text-primary",
        )}
        title={m.comments.openBadge(feedback.open)}
        data-testid={`doc-comments-badge-${doc.id}`}
      >
        {feedback.openQuestions > 0 ? (
          <HelpCircle className="size-2.5" aria-hidden />
        ) : (
          <MessageSquare className="size-2.5" aria-hidden />
        )}
        {feedback.open}
      </span>
    );
  };

  const renderDocBadges = (doc: DocMeta) => (
    <>
      {grouped && langFilter === "all" && (
        <span className="mt-0.5 shrink-0 rounded bg-muted px-1 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">
          {m.langBadge[doc.language]}
        </span>
      )}
      {useFallback && doc.language === "en" && (
        <span
          className="mt-0.5 shrink-0 rounded border border-border bg-muted/60 px-1 py-0.5 text-[10px] font-medium text-muted-foreground"
          data-testid={`doc-fallback-badge-${doc.id}`}
        >
          {m.fallbackBadge}
        </span>
      )}
      {features.staleDetection && doc.translationStatus === "stale" && (
        <span
          className="mt-0.5 shrink-0 rounded bg-amber-500/15 px-1 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400"
          title={m.staleBadge}
          data-testid={`doc-stale-badge-${doc.id}`}
        >
          !
        </span>
      )}
      {renderFeedbackBadge(doc)}
    </>
  );

  const renderDocRow = (doc: DocMeta, labelOverride?: string) => {
    const selected = doc.id === activeId;
    return (
      <li key={doc.id}>
        <button
          type="button"
          onClick={() => selectDoc(doc.id)}
          onMouseEnter={() => onPrefetch?.(doc.id)}
          onFocus={() => onPrefetch?.(doc.id)}
          title={labelOverride ? doc.title : undefined}
          className={cn(
            "flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors",
            selected ? "bg-primary/10 font-medium text-primary" : "text-foreground hover:bg-muted/60",
          )}
          data-testid={`doc-item-${doc.id}`}
        >
          <FileText className="mt-0.5 size-3.5 shrink-0 opacity-65" aria-hidden />
          <span className="min-w-0 flex-1 leading-snug">{labelOverride ?? doc.title}</span>
          {renderDocBadges(doc)}
        </button>
      </li>
    );
  };

  const renderFolderBranch = (category: DocCategory, node: FolderNode<DocCategory, DocSource>) => {
    // Leaf-collapse subfolders that only contain their own README index (matches docs-hub).
    if (isLeafFolder(node) && node.indexDoc) {
      return renderDocRow(node.indexDoc, formatFolderName(node.name));
    }

    const folderKey = `${category}/${node.path}`;
    const containsActive = folderContainsDoc(node, activeId);
    const isCollapsed = !hasSearchOrDomain && !containsActive && Boolean(collapsedFolders[folderKey]);
    const indexDoc = node.indexDoc;
    const indexSelected = Boolean(indexDoc && indexDoc.id === activeId);
    const count = countFolderDocs(node);

    return (
      <li key={folderKey} className="space-y-0.5">
        <div
          className={cn(
            "flex items-center gap-0.5 rounded-md pr-1.5 transition-colors",
            indexSelected ? "bg-primary/10 text-primary" : "text-foreground hover:bg-muted/50",
          )}
        >
          <button
            type="button"
            onClick={() => toggleFolder(folderKey)}
            className="flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground"
            aria-expanded={!isCollapsed}
            aria-label={formatFolderName(node.name)}
          >
            {isCollapsed ? <ChevronRight className="size-3.5" aria-hidden /> : <ChevronDown className="size-3.5" aria-hidden />}
          </button>
          <button
            type="button"
            onClick={() => {
              if (indexDoc) {
                selectDoc(indexDoc.id);
              } else {
                toggleFolder(folderKey);
              }
            }}
            onMouseEnter={() => {
              if (indexDoc) onPrefetch?.(indexDoc.id);
            }}
            onFocus={() => {
              if (indexDoc) onPrefetch?.(indexDoc.id);
            }}
            className={cn(
              "flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left text-[13px]",
              indexSelected ? "font-medium text-primary" : "font-medium text-foreground/90",
            )}
            data-testid={indexDoc ? `doc-item-${indexDoc.id}` : `doc-folder-${folderKey}`}
          >
            {isCollapsed ? (
              <Folder className="size-3.5 shrink-0 opacity-70" aria-hidden />
            ) : (
              <FolderOpen className="size-3.5 shrink-0 opacity-70" aria-hidden />
            )}
            <span className="min-w-0 flex-1 truncate">{formatFolderName(node.name)}</span>
            {indexDoc && renderDocBadges(indexDoc)}
          </button>
          <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-muted-foreground">
            {count}
          </span>
        </div>
        {!isCollapsed && (
          <ul className="ml-3 space-y-0.5 border-l border-border/70 pl-2">
            {node.docs.map((doc) => renderDocRow(doc))}
            {node.children.map((child) => renderFolderBranch(category, child))}
          </ul>
        )}
      </li>
    );
  };

  /** Shared filter controls rendered inside the desktop popover OR the mobile drawer filter section. */
  const renderFiltersBody = (onDone?: () => void) => (
    <div className="space-y-3">
      {features.languageFilter && langCounts.hasEs && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {m.langFilter.label}
          </div>
          <div
            className="grid grid-cols-3 rounded-md border border-border bg-muted/40 p-0.5 text-xs font-medium"
            role="group"
            aria-label={m.langFilter.label}
            data-testid="docs-lang-filter"
          >
            {(["en", "es", "all"] as const).map((code) => {
              const active = langFilter === code;
              const count = langCounts[code];
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => handleLangChange(code)}
                  onMouseEnter={() => {
                    if (code !== "all" && activeDoc && activeDoc.language !== code && activeDoc.pairedDocId) {
                      onPrefetch?.(activeDoc.pairedDocId);
                    }
                  }}
                  className={cn(
                    "rounded px-1.5 py-1.5 text-center transition-colors",
                    active ? "bg-surface text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                  )}
                  aria-pressed={active}
                  data-testid={`docs-lang-${code}`}
                >
                  {m.langFilter[code]} <span className="text-[10px] opacity-70">({count})</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {features.domainFilters && availableDomains.length > 1 && (
        <div className="space-y-1.5" role="group" aria-label={m.domainFilter.label} data-testid="docs-domain-filter">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {m.domainFilter.label}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedDomains([])}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                selectedDomains.length === 0
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-surface text-muted-foreground hover:text-foreground",
              )}
              aria-pressed={selectedDomains.length === 0}
              data-testid="docs-domain-all"
            >
              {m.domainFilter.all}
            </button>
            {availableDomains.map((cat) => {
              const active = selectedDomains.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => toggleDomain(cat)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-surface text-muted-foreground hover:text-foreground",
                  )}
                  aria-pressed={active}
                  data-testid={`docs-domain-${cat}`}
                >
                  <span>{m.categoryShort[cat]}</span>
                  <span className={cn("text-[10px] tabular-nums", active ? "opacity-90" : "opacity-65")}>
                    {domainCounts[cat]}
                  </span>
                </button>
              );
            })}
            {features.comments && (openFeedbackDocsCount > 0 || onlyOpenFeedback) && (
              <button
                type="button"
                onClick={() => setOnlyOpenFeedback((prev) => !prev)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                  onlyOpenFeedback
                    ? "border-amber-600 bg-amber-600 text-white"
                    : "border-amber-500/40 bg-amber-500/10 text-amber-800 hover:bg-amber-500/20 dark:text-amber-300",
                )}
                aria-pressed={onlyOpenFeedback}
                data-testid="docs-filter-open-feedback"
              >
                <MessageSquare className="size-3" aria-hidden />
                <span>{m.comments.openFilterPill}</span>
                <span className="text-[10px] tabular-nums opacity-85">{openFeedbackDocsCount}</span>
              </button>
            )}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-border pt-2 text-[11px]">
        <span className="text-muted-foreground">{m.domainFilter.showing(filtered.length, langCounts[langFilter])}</span>
        <div className="flex items-center gap-2">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="font-medium text-primary hover:underline"
              data-testid="docs-clear-filters"
            >
              {m.domainFilter.clear}
            </button>
          )}
          {onDone && (
            <Button type="button" size="sm" variant="secondary" onClick={onDone}>
              {m.doneBtn}
            </Button>
          )}
        </div>
      </div>
    </div>
  );

  /** Shared active-filter dismissible chips strip (compact single-line scroll on mobile, wrapped on desktop). */
  const renderActiveFilterChips = (compact = false) => {
    if (!hasActiveFilters) return null;
    return (
      <div
        className={cn(
          "flex items-center gap-1.5 text-[11px]",
          compact ? "overflow-x-auto pb-0.5 whitespace-nowrap" : "flex-wrap",
        )}
        data-testid={compact ? "docs-mobile-active-filters" : "docs-active-filters"}
      >
        {hasNonDefaultLang && (
          <button
            type="button"
            onClick={() => handleLangChange(defaultLang)}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 font-medium text-primary"
          >
            <span>{m.langFilter[langFilter]}</span>
            <X className="size-3" aria-hidden />
          </button>
        )}
        {selectedDomains.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => toggleDomain(cat)}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 font-medium text-primary"
          >
            <span>{m.categoryShort[cat]}</span>
            <X className="size-3" aria-hidden />
          </button>
        ))}
        {onlyOpenFeedback && (
          <button
            type="button"
            onClick={() => setOnlyOpenFeedback(false)}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-medium text-amber-800 dark:text-amber-300"
          >
            <span>{m.comments.openFilterPill}</span>
            <X className="size-3" aria-hidden />
          </button>
        )}
        <span className="ml-auto shrink-0 text-muted-foreground tabular-nums">
          {m.domainFilter.showing(filtered.length, langCounts[langFilter])}
        </span>
        <button
          type="button"
          onClick={clearFilters}
          className="inline-flex shrink-0 items-center gap-0.5 font-medium text-primary hover:underline"
          data-testid={compact ? "docs-mobile-clear-filters" : "docs-clear-filters-inline"}
        >
          {m.domainFilter.clear}
        </button>
      </div>
    );
  };

  /** Shared Core Spine + Folded Domain Tree body used in both the desktop sidebar and mobile drawer. */
  const renderNavTree = () => (
    <>
      {quickSpine.length > 0 && (
        <div
          className="mb-2.5 flex flex-wrap gap-1 border-b border-border pb-2.5"
          data-testid="docs-quick-spine"
        >
          {quickSpine.map(({ key, doc }) => {
            const selected = doc.id === activeId;
            return (
              <button
                key={key}
                type="button"
                onClick={() => selectDoc(doc.id)}
                onMouseEnter={() => onPrefetch?.(doc.id)}
                onFocus={() => onPrefetch?.(doc.id)}
                title={doc.title}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                  selected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-muted/40 text-foreground hover:bg-muted",
                )}
                data-testid={`doc-item-${doc.id}`}
              >
                <span>{m.quickSpine[key]}</span>
              </button>
            );
          })}
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="px-2 py-4 text-center text-xs text-muted-foreground">{m.emptyList}</p>
      ) : (
        <div className="space-y-2">
          {sections.map((section) => {
            const hasActive = section.items.some((d) => d.id === activeId);
            const isCollapsed =
              grouped &&
              !hasSearchOrDomain &&
              !hasActive &&
              Boolean(collapsedSections[section.category]);
            const domainIndex = section.tree.indexDoc;
            const domainIndexSelected = Boolean(domainIndex && domainIndex.id === activeId);
            const sectionCount = countFolderDocs(section.tree);

            return (
              <div key={section.category} className="space-y-1">
                {grouped && (
                  <div
                    className={cn(
                      "flex items-center gap-0.5 rounded-md pr-1.5 transition-colors",
                      domainIndexSelected
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSection(section.category)}
                      className="flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground"
                      aria-expanded={!isCollapsed}
                      aria-label={m.categories[section.category]}
                    >
                      {isCollapsed ? (
                        <ChevronRight className="size-3.5" aria-hidden />
                      ) : (
                        <ChevronDown className="size-3.5" aria-hidden />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (domainIndex) {
                          selectDoc(domainIndex.id);
                        } else {
                          toggleSection(section.category);
                        }
                      }}
                      onMouseEnter={() => {
                        if (domainIndex) onPrefetch?.(domainIndex.id);
                      }}
                      onFocus={() => {
                        if (domainIndex) onPrefetch?.(domainIndex.id);
                      }}
                      className={cn(
                        "flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left text-[11px] font-semibold uppercase tracking-wide",
                        domainIndexSelected ? "text-primary" : "text-muted-foreground hover:text-foreground",
                      )}
                      data-testid={domainIndex ? `doc-item-${domainIndex.id}` : `doc-section-${section.category}`}
                    >
                      <span className="min-w-0 flex-1 truncate">{m.categories[section.category]}</span>
                      {domainIndex && renderDocBadges(domainIndex)}
                    </button>
                    <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-muted-foreground">
                      {sectionCount}
                    </span>
                  </div>
                )}

                {!isCollapsed && (
                  <ul className={cn("space-y-0.5", grouped && "pl-1")}>
                    {grouped ? (
                      <>
                        {section.tree.docs.map((doc) => renderDocRow(doc))}
                        {section.tree.children.map((child) => renderFolderBranch(section.category, child))}
                      </>
                    ) : (
                      section.items.map((doc) => renderDocRow(doc))
                    )}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );

  return (
    <section className="min-w-0 max-w-full space-y-3 sm:space-y-4" data-testid={testId}>
      {/* Compact mobile-first header; verbose sync hint hidden on narrow phones so the doc starts above the fold */}
      <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-semibold sm:text-xl">{title}</h1>
          <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">{subtitle}</p>
          {hint && <p className="mt-1 hidden text-xs text-muted-foreground sm:block">{hint}</p>}
        </div>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={toggleSidebar}
          aria-pressed={sidebarCollapsed}
          title={`${sidebarCollapsed ? m.showSidebar : m.hideSidebar} ([)`}
          className="hidden lg:inline-flex"
          data-testid="docs-sidebar-toggle"
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="mr-1.5 size-3.5" aria-hidden />
          ) : (
            <PanelLeftClose className="mr-1.5 size-3.5" aria-hidden />
          )}
          <span>{sidebarCollapsed ? m.showSidebar : m.hideSidebar}</span>
          <kbd className="ml-1.5 rounded border border-border bg-muted px-1 text-[10px] font-mono text-muted-foreground">
            [
          </kbd>
        </Button>
      </div>

      {/* Mobile-first compact sticky navigation & filters trigger bar (< lg) — sticks right below h-14 app header */}
      <div className="sticky top-14 z-20 space-y-1.5 bg-background/95 py-1.5 backdrop-blur lg:hidden">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setMobileFiltersExpanded(false);
              setMobileNavOpen(true);
            }}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-left text-xs font-medium text-foreground shadow-xs hover:bg-muted/50"
            data-testid="docs-mobile-nav-trigger"
          >
            <BookOpen className="size-4 shrink-0 text-primary" aria-hidden />
            <span className="min-w-0 flex-1 truncate">
              {activeDoc ? activeDoc.title : m.browseDocs}
            </span>
            <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold tabular-nums text-muted-foreground">
              {filtered.length}
            </span>
          </button>

          {showFiltersControl && (
            <button
              type="button"
              onClick={() => {
                setMobileFiltersExpanded(true);
                setMobileNavOpen(true);
              }}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium shadow-xs transition-colors",
                activePopoverFilterCount > 0
                  ? "border-primary/50 bg-primary/10 text-primary"
                  : "border-border bg-surface text-foreground hover:bg-muted/50",
              )}
              data-testid="docs-mobile-filters-trigger"
            >
              <SlidersHorizontal className="size-3.5" aria-hidden />
              <span>{m.filtersBtn}</span>
              {activePopoverFilterCount > 0 && (
                <span className="inline-flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground tabular-nums">
                  {activePopoverFilterCount}
                </span>
              )}
            </button>
          )}
        </div>
        {renderActiveFilterChips(true)}
      </div>

      {/* Mobile slide-over navigation & filters drawer (< lg) */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={m.browseDocs}
          data-testid="docs-mobile-drawer"
        >
          <button
            type="button"
            aria-label={m.closeDrawer}
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative z-10 flex h-full w-[min(22rem,90vw)] flex-col border-r border-border bg-surface shadow-xl">
            <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <BookOpen className="size-4 text-primary" aria-hidden />
                <span>{m.browseDocs}</span>
                <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                  {filtered.length}
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setMobileNavOpen(false)}
                aria-label={m.closeDrawer}
                data-testid="docs-mobile-drawer-close"
              >
                <X className="size-4" aria-hidden />
              </Button>
            </div>

            <div className="space-y-2.5 border-b border-border p-3">
              <div className="flex items-center gap-1.5">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={m.searchPlaceholder}
                    className="w-full pl-8 pr-7"
                    data-testid="docs-mobile-search"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                      aria-label={m.domainFilter.clear}
                    >
                      <X className="size-3.5" aria-hidden />
                    </button>
                  )}
                </div>
                {showFiltersControl && (
                  <button
                    type="button"
                    onClick={() => setMobileFiltersExpanded((v) => !v)}
                    aria-expanded={mobileFiltersExpanded}
                    className={cn(
                      "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors",
                      mobileFiltersExpanded || activePopoverFilterCount > 0
                        ? "border-primary/50 bg-primary/10 text-primary"
                        : "border-border bg-surface text-foreground hover:bg-muted/60",
                    )}
                  >
                    <SlidersHorizontal className="size-3.5" aria-hidden />
                    <span>{m.filtersBtn}</span>
                    {activePopoverFilterCount > 0 && (
                      <span className="inline-flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground tabular-nums">
                        {activePopoverFilterCount}
                      </span>
                    )}
                  </button>
                )}
              </div>

              {showFiltersControl && mobileFiltersExpanded && (
                <div className="rounded-lg border border-border bg-muted/20 p-2.5">
                  {renderFiltersBody(() => setMobileFiltersExpanded(false))}
                </div>
              )}

              {!mobileFiltersExpanded && renderActiveFilterChips()}
            </div>

            <div className="flex-1 overflow-y-auto p-3">{renderNavTree()}</div>
          </div>
        </div>
      )}

      {/* Main layout: minmax(0,1fr) single column on mobile; collapsible sidebar + document on desktop (>= lg) */}
      <div className={cn("grid min-w-0 grid-cols-1 gap-4", !sidebarCollapsed && "lg:grid-cols-[17.5rem_minmax(0,1fr)]")}>
        {!sidebarCollapsed && (
          <aside className="hidden space-y-2.5 lg:block" data-testid="docs-sidebar">
            {/* Compact Search + Filters popover trigger (matches docs-hub, zero wall of chips) */}
            <div className="relative flex items-center gap-1.5" ref={desktopFiltersRef}>
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={m.searchPlaceholder}
                  className="w-full pl-8 pr-7"
                  data-testid="docs-search"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                    aria-label={m.domainFilter.clear}
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                )}
              </div>

              {showFiltersControl && (
                <button
                  type="button"
                  onClick={() => setFiltersOpen((o) => !o)}
                  aria-expanded={filtersOpen}
                  aria-haspopup="dialog"
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors",
                    filtersOpen || activePopoverFilterCount > 0
                      ? "border-primary/50 bg-primary/10 text-primary"
                      : "border-border bg-surface text-foreground hover:bg-muted/60",
                  )}
                  data-testid="docs-filters-trigger"
                >
                  <SlidersHorizontal className="size-3.5" aria-hidden />
                  <span>{m.filtersBtn}</span>
                  {activePopoverFilterCount > 0 && (
                    <span className="inline-flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground tabular-nums">
                      {activePopoverFilterCount}
                    </span>
                  )}
                </button>
              )}

              {showFiltersControl && filtersOpen && (
                <div
                  role="dialog"
                  aria-label={m.filtersBtn}
                  className="absolute left-0 right-0 top-full z-30 mt-1.5 rounded-lg border border-border bg-surface p-3 shadow-lg"
                  data-testid="docs-filters-popover"
                >
                  {renderFiltersBody(() => setFiltersOpen(false))}
                </div>
              )}
            </div>

            {renderActiveFilterChips()}

            <Card className="max-h-[72vh] overflow-y-auto p-2.5">{renderNavTree()}</Card>
          </aside>
        )}

        <Card className="min-w-0 max-w-full overflow-x-clip p-3.5 sm:p-6">
          {loading && !activeDoc ? (
            <p className="text-sm text-muted-foreground">{m.loading}</p>
          ) : !activeDoc ? (
            <p className="text-sm text-muted-foreground">{m.selectPrompt}</p>
          ) : (
            <div className={cn("space-y-4 transition-opacity duration-150", fetching && "opacity-75")}>
              {/* Clickable breadcrumbs + metadata + compact view/export actions */}
              <div className="space-y-2.5 border-b border-border pb-3">
                {breadcrumbs.length > 0 && (
                  <nav
                    aria-label="Breadcrumb"
                    className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground"
                    data-testid="docs-breadcrumbs"
                  >
                    {breadcrumbs.map((crumb, idx) => (
                      <span key={`${crumb.label}-${idx}`} className="inline-flex items-center gap-1">
                        {idx > 0 && <ChevronRight className="size-3 opacity-60" aria-hidden />}
                        {crumb.docId ? (
                          <button
                            type="button"
                            onClick={() => selectDoc(crumb.docId!)}
                            onMouseEnter={() => onPrefetch?.(crumb.docId!)}
                            className="font-medium text-muted-foreground transition-colors hover:text-primary hover:underline"
                          >
                            {crumb.label}
                          </button>
                        ) : (
                          <span className={cn(idx === breadcrumbs.length - 1 && "font-medium text-foreground")}>
                            {crumb.label}
                          </span>
                        )}
                      </span>
                    ))}
                  </nav>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span className="rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[11px] text-muted-foreground">
                      {m.sources[activeDoc.source]}
                    </span>
                    <span className="rounded-full border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">
                      {m.langBadge[activeDoc.language]}
                    </span>
                    <span
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[11px] text-muted-foreground"
                      data-testid="doc-reading-time"
                    >
                      <Clock className="size-3" aria-hidden />
                      {m.minRead(activeDoc.readingMinutes)}
                    </span>
                    {features.staleDetection && activeDoc.translationStatus === "stale" && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400"
                        data-testid="doc-stale-pill"
                      >
                        <AlertTriangle className="size-3" aria-hidden />
                        {m.staleBadge}
                      </span>
                    )}
                    <span className="hidden truncate text-xs text-muted-foreground sm:inline">{activeDoc.pathLabel}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {features.markdownToggle && (
                      <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5" role="group" aria-label="View format">
                        <button
                          type="button"
                          onClick={() => setMode("html")}
                          className={cn(
                            "inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors",
                            mode === "html" ? "bg-surface text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                          )}
                          data-testid="doc-mode-html"
                        >
                          <Eye className="size-3.5" aria-hidden />
                          {m.viewHtml}
                        </button>
                        <button
                          type="button"
                          onClick={() => setMode("markdown")}
                          className={cn(
                            "inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors",
                            mode === "markdown" ? "bg-surface text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                          )}
                          data-testid="doc-mode-markdown"
                        >
                          <Code2 className="size-3.5" aria-hidden />
                          {m.viewMarkdown}
                        </button>
                      </div>
                    )}
                    {features.copyMarkdown && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => void copyMarkdown()}
                        aria-label={m.copyMarkdown}
                        data-testid="doc-copy-md"
                      >
                        {copied ? <Check className="size-3.5 sm:mr-1" /> : <Copy className="size-3.5 sm:mr-1" />}
                        <span className="hidden sm:inline">{m.copyMarkdown}</span>
                      </Button>
                    )}
                    {features.exportHtml && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={exportHtml}
                        aria-label={m.exportHtml}
                        data-testid="doc-export-html"
                      >
                        <Download className="size-3.5 sm:mr-1" />
                        <span className="hidden sm:inline">{m.exportHtml}</span>
                      </Button>
                    )}
                    {features.comments && footer && (
                      <Button
                        type="button"
                        size="sm"
                        variant={activeDocFeedback && activeDocFeedback.open > 0 ? "secondary" : "ghost"}
                        onClick={() => document.getElementById("doc-comments")?.scrollIntoView({ behavior: "smooth" })}
                        data-testid="doc-jump-comments"
                      >
                        <MessageSquare className="size-3.5 sm:mr-1" aria-hidden />
                        <span className="hidden sm:inline">{m.comments.jumpButton}</span>
                        {activeDocFeedback && activeDocFeedback.open > 0 && (
                          <span className="ml-1 rounded-full bg-amber-500/20 px-1.5 py-0.25 text-[10px] font-semibold tabular-nums text-amber-800 dark:text-amber-300">
                            {activeDocFeedback.open}
                          </span>
                        )}
                      </Button>
                    )}
                    {features.print && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => window.print()}
                        aria-label={m.print}
                        className="hidden sm:inline-flex"
                      >
                        <Printer className="size-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {useFallback && activeDoc.language === "en" && !activeDoc.pairedDocId && (
                <div
                  className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground"
                  data-testid="doc-fallback-notice"
                >
                  <Info className="size-4 shrink-0" aria-hidden />
                  <span>{m.fallbackNotice}</span>
                </div>
              )}

              {activeDoc.translationStatus === "stale" && (
                <div
                  className="flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300"
                  data-testid="doc-stale-notice"
                >
                  <AlertTriangle className="size-4 shrink-0" aria-hidden />
                  <span>{m.staleNotice}</span>
                </div>
              )}

              {/* Mobile / tablet collapsible "On this page" TOC (< xl) */}
              {showToc && (
                <details
                  className="rounded-lg border border-border bg-muted/25 px-3 py-2 text-xs xl:hidden"
                  data-testid="docs-mobile-toc"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between font-medium text-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <List className="size-3.5 text-muted-foreground" aria-hidden />
                      {m.onThisPage}
                    </span>
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
                      {activeDoc.headings.length}
                    </span>
                  </summary>
                  <ul className="mt-2 space-y-1 border-t border-border pt-2">
                    {activeDoc.headings.map((h, idx) => (
                      <li key={`${h.id}-${idx}`} className={cn(h.level === 3 && "pl-3")}>
                        <a href={`#${h.id}`} className="block py-0.5 text-muted-foreground hover:text-primary">
                          {h.text}
                        </a>
                      </li>
                    ))}
                  </ul>
                </details>
              )}

              {/* Reading pane + optional sticky desktop "On this page" TOC */}
              <div className={cn(showToc && "xl:grid xl:grid-cols-[minmax(0,1fr)_13.5rem] xl:items-start xl:gap-8")}>
                <div className="min-w-0">
                  {mode === "html" ? (
                    <article
                      className="doc-prose"
                      data-testid="doc-html-view"
                      // HTML is generated exclusively by our XSS-safe markdownToHtml serializer.
                      dangerouslySetInnerHTML={{ __html: activeDoc.html }}
                    />
                  ) : (
                    <pre
                      className="max-h-[70vh] overflow-auto rounded-md border border-border bg-muted/40 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap sm:p-4"
                      data-testid="doc-md-view"
                    >
                      {activeDoc.markdown}
                    </pre>
                  )}

                  {/* Prev / Next document footer */}
                  {(prevDoc || nextDoc) && (
                    <nav
                      aria-label="Document pagination"
                      className="mt-8 grid min-w-0 grid-cols-1 gap-2.5 border-t border-border pt-4 sm:grid-cols-2 sm:gap-3"
                      data-testid="docs-prev-next"
                    >
                      <div className="min-w-0">
                        {prevDoc && (
                          <button
                            type="button"
                            onClick={() => selectDoc(prevDoc.id)}
                            onMouseEnter={() => onPrefetch?.(prevDoc.id)}
                            onFocus={() => onPrefetch?.(prevDoc.id)}
                            className="group flex w-full min-w-0 flex-col items-start rounded-lg border border-border bg-surface p-3 text-left transition-colors hover:border-primary/50 hover:bg-muted/40"
                            data-testid="docs-prev"
                          >
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground group-hover:text-primary">
                              <ArrowLeft className="size-3" aria-hidden />
                              {m.prevDoc}
                            </span>
                            <span className="mt-0.5 w-full truncate text-sm font-medium text-foreground">{prevDoc.title}</span>
                          </button>
                        )}
                      </div>
                      <div className="min-w-0">
                        {nextDoc && (
                          <button
                            type="button"
                            onClick={() => selectDoc(nextDoc.id)}
                            onMouseEnter={() => onPrefetch?.(nextDoc.id)}
                            onFocus={() => onPrefetch?.(nextDoc.id)}
                            className="group flex w-full min-w-0 flex-col items-end rounded-lg border border-border bg-surface p-3 text-right transition-colors hover:border-primary/50 hover:bg-muted/40"
                            data-testid="docs-next"
                          >
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground group-hover:text-primary">
                              {m.nextDoc}
                              <ArrowRight className="size-3" aria-hidden />
                            </span>
                            <span className="mt-0.5 w-full truncate text-sm font-medium text-foreground">{nextDoc.title}</span>
                          </button>
                        )}
                      </div>
                    </nav>
                  )}

                  {footer}
                </div>

                {showToc && (
                  <aside
                    className="hidden xl:sticky xl:top-20 xl:block xl:max-h-[75vh] xl:overflow-y-auto xl:border-l xl:border-border xl:pl-4"
                    aria-label={m.onThisPage}
                    data-testid="docs-toc"
                  >
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {m.onThisPage}
                    </p>
                    <ul className="space-y-1 text-xs">
                      {activeDoc.headings.map((h, idx) => (
                        <li key={`${h.id}-${idx}`} className={cn(h.level === 3 && "pl-3")}>
                          <a
                            href={`#${h.id}`}
                            className="block leading-snug text-muted-foreground transition-colors hover:text-primary"
                          >
                            {h.text}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </aside>
                )}
              </div>
            </div>
          )}
        </Card>
      </div>
    </section>
  );
}
