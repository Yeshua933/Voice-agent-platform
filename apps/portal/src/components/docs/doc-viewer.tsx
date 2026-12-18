// Reusable Markdown <-> HTML documentation viewer used by both `/help` and `/console/docs`.
// Mirrors the shared `docs-hub` navigation & reading structure: Core Spine pills, compact Filters popover,
// folded domain index headings, nested subfolder tree, collapsible sidebar rail, breadcrumbs, reading time,
// sticky "On this page" TOC, and Prev/Next document footer.
import { wrapStandaloneHtml } from "@vap/context";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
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
  Info,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { countDocsByCategory, filterDocs, type DocLanguageFilter } from "../../lib/docs-filter";
import {
  buildDocBreadcrumbs,
  buildFolderTree,
  countFolderDocs,
  flattenNavOrder,
  folderContainsDoc,
  formatFolderName,
  isLeafFolder,
  pickQuickSpine,
  type DocSectionTree,
  type FolderNode,
} from "../../lib/docs-tree";
import { cn } from "../../lib/utils";
import { docsMessages as m } from "../../messages/docs";
import type { DocCategory, DocMeta, DocWireDetail } from "../../server/docs";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { Input } from "../ui/input";
import { toast } from "../ui/toaster";

const CATEGORY_ORDER: DocCategory[] = [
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
  onSelect: (id: string) => void;
  onPrefetch?: (id: string) => void;
  testId: string;
}) {
  const defaultLang: DocLanguageFilter = grouped ? (initialLanguage ?? "en") : "all";
  const [query, setQuery] = useState("");
  const [langFilter, setLangFilter] = useState<DocLanguageFilter>(defaultLang);
  const [selectedDomains, setSelectedDomains] = useState<DocCategory[]>([]);
  const [mode, setMode] = useState<"html" | "markdown">("html");
  const [copied, setCopied] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState<Partial<Record<DocCategory, boolean>>>({
    customer_help: true,
  });
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readStoredSidebarCollapsed);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersRef = useRef<HTMLDivElement | null>(null);

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage quota / private mode failures.
      }
      return next;
    });
  };

  // `[` toggles the collapsible sidebar rail when not typing into a form field.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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

  // Close Filters popover on outside click or Escape.
  useEffect(() => {
    if (!filtersOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (filtersRef.current && !filtersRef.current.contains(e.target as Node)) {
        setFiltersOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFiltersOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [filtersOpen]);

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
    setLangFilter(defaultLang);
  };

  const useFallback = grouped && langFilter === "es";

  const langCounts = useMemo(() => {
    const en = filterDocs(docs, { language: "en" }).length;
    const es = filterDocs(docs, { language: "es", fallbackToCanonical: grouped }).length;
    const hasEs = docs.some((d) => d.language === "es");
    return { en, es, all: docs.length, hasEs };
  }, [docs, grouped]);

  const domainCounts = useMemo(
    () => countDocsByCategory(docs, langFilter, { fallbackToCanonical: useFallback }),
    [docs, langFilter, useFallback],
  );
  const availableDomains = useMemo(
    () => CATEGORY_ORDER.filter((cat) => (domainCounts[cat] ?? 0) > 0),
    [domainCounts],
  );

  const visibleInLanguage = useMemo(
    () => filterDocs(docs, { language: langFilter, fallbackToCanonical: useFallback }),
    [docs, langFilter, useFallback],
  );

  const filtered = useMemo(
    () => filterDocs(docs, { query, language: langFilter, categories: selectedDomains, fallbackToCanonical: useFallback }),
    [docs, langFilter, query, selectedDomains, useFallback],
  );

  const hasSearchOrDomain = query.trim().length > 0 || selectedDomains.length > 0;
  const hasNonDefaultLang = grouped && langFilter !== defaultLang;
  const hasActiveFilters = hasSearchOrDomain || hasNonDefaultLang;
  const activePopoverFilterCount = selectedDomains.length + (hasNonDefaultLang ? 1 : 0);
  const showFiltersPopover = grouped && (langCounts.hasEs || availableDomains.length > 1);

  // Core Spine quick pills pinned at the top of the sidebar when unfiltered (matching docs-hub).
  const quickSpine = useMemo(() => {
    if (!grouped || hasSearchOrDomain) return [];
    return pickQuickSpine(filtered);
  }, [filtered, grouped, hasSearchOrDomain]);

  const pinnedIds = useMemo(() => new Set(quickSpine.map((item) => item.doc.id)), [quickSpine]);

  const sections = useMemo<DocSectionTree[]>(() => {
    if (!grouped) {
      return [
        {
          category: "customer_help" as DocCategory,
          items: filtered,
          tree: buildFolderTree(filtered),
        },
      ];
    }
    return CATEGORY_ORDER.map((cat) => {
      const catItems = filtered.filter((d) => d.category === cat && !(cat === "overview" && pinnedIds.has(d.id)));
      return {
        category: cat,
        items: catItems,
        tree: buildFolderTree(catItems),
      };
    }).filter((s) => s.items.length > 0);
  }, [filtered, grouped, pinnedIds]);

  // Flat ordered doc list for Prev / Next document footer.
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
      {doc.translationStatus === "stale" && (
        <span
          className="mt-0.5 shrink-0 rounded bg-amber-500/15 px-1 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400"
          title={m.staleBadge}
          data-testid={`doc-stale-badge-${doc.id}`}
        >
          !
        </span>
      )}
    </>
  );

  const renderDocRow = (doc: DocMeta, labelOverride?: string) => {
    const selected = doc.id === activeId;
    return (
      <li key={doc.id}>
        <button
          type="button"
          onClick={() => onSelect(doc.id)}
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

  const renderFolderBranch = (category: DocCategory, node: FolderNode) => {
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
                onSelect(indexDoc.id);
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

  return (
    <section className="space-y-4" data-testid={testId}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold">{title}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>
          {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
        </div>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={toggleSidebar}
          aria-pressed={sidebarCollapsed}
          title={`${sidebarCollapsed ? m.showSidebar : m.hideSidebar} ([)`}
          data-testid="docs-sidebar-toggle"
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="mr-1.5 size-3.5" aria-hidden />
          ) : (
            <PanelLeftClose className="mr-1.5 size-3.5" aria-hidden />
          )}
          <span>{sidebarCollapsed ? m.showSidebar : m.hideSidebar}</span>
          <kbd className="ml-1.5 hidden rounded border border-border bg-muted px-1 text-[10px] font-mono text-muted-foreground sm:inline">
            [
          </kbd>
        </Button>
      </div>

      <div className={cn("grid gap-4", sidebarCollapsed ? "grid-cols-1" : "lg:grid-cols-[17.5rem_minmax(0,1fr)]")}>
        {!sidebarCollapsed && (
          <aside className="space-y-2.5" data-testid="docs-sidebar">
            {/* Compact Search + Filters popover trigger (matches docs-hub) */}
            <div className="relative flex items-center gap-1.5" ref={filtersRef}>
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

              {showFiltersPopover && (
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

              {showFiltersPopover && filtersOpen && (
                <div
                  role="dialog"
                  aria-label={m.filtersBtn}
                  className="absolute left-0 right-0 top-full z-30 mt-1.5 space-y-3 rounded-lg border border-border bg-surface p-3 shadow-lg"
                  data-testid="docs-filters-popover"
                >
                  {langCounts.hasEs && (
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
                                "rounded px-1.5 py-1 text-center transition-colors",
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

                  {availableDomains.length > 1 && (
                    <div className="space-y-1.5" role="group" aria-label={m.domainFilter.label} data-testid="docs-domain-filter">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {m.domainFilter.label}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedDomains([])}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors",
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
                                "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors",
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
                      <Button type="button" size="sm" variant="secondary" onClick={() => setFiltersOpen(false)}>
                        {m.doneBtn}
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Active filter tags bar */}
            {hasActiveFilters && (
              <div className="flex flex-wrap items-center gap-1 text-[11px]" data-testid="docs-active-filters">
                {hasNonDefaultLang && (
                  <button
                    type="button"
                    onClick={() => handleLangChange(defaultLang)}
                    className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 font-medium text-primary"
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
                    className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 font-medium text-primary"
                  >
                    <span>{m.categoryShort[cat]}</span>
                    <X className="size-3" aria-hidden />
                  </button>
                ))}
                <span className="ml-auto text-muted-foreground tabular-nums">
                  {m.domainFilter.showing(filtered.length, langCounts[langFilter])}
                </span>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline"
                  data-testid="docs-clear-filters-inline"
                >
                  {m.domainFilter.clear}
                </button>
              </div>
            )}

            <Card className="max-h-[72vh] overflow-y-auto p-2.5">
              {/* Pinned Core Spine quick pills when unfiltered */}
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
                        onClick={() => onSelect(doc.id)}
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
                              domainIndexSelected ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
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
                                  onSelect(domainIndex.id);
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
            </Card>
          </aside>
        )}

        <Card className="min-w-0 p-4 sm:p-6">
          {loading && !activeDoc ? (
            <p className="text-sm text-muted-foreground">{m.loading}</p>
          ) : !activeDoc ? (
            <p className="text-sm text-muted-foreground">{m.selectPrompt}</p>
          ) : (
            <div className={cn("space-y-4 transition-opacity duration-150", fetching && "opacity-75")}>
              {/* Clickable breadcrumbs + metadata + view/export actions */}
              <div className="space-y-2.5 border-b border-border pb-3">
                {breadcrumbs.length > 0 && (
                  <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground" data-testid="docs-breadcrumbs">
                    {breadcrumbs.map((crumb, idx) => (
                      <span key={`${crumb.label}-${idx}`} className="inline-flex items-center gap-1">
                        {idx > 0 && <ChevronRight className="size-3 opacity-60" aria-hidden />}
                        {crumb.docId ? (
                          <button
                            type="button"
                            onClick={() => onSelect(crumb.docId!)}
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
                    {activeDoc.translationStatus === "stale" && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400"
                        data-testid="doc-stale-pill"
                      >
                        <AlertTriangle className="size-3" aria-hidden />
                        {m.staleBadge}
                      </span>
                    )}
                    <span className="truncate text-xs text-muted-foreground">{activeDoc.pathLabel}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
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
                    <Button type="button" size="sm" variant="secondary" onClick={() => void copyMarkdown()} data-testid="doc-copy-md">
                      {copied ? <Check className="mr-1 size-3.5" /> : <Copy className="mr-1 size-3.5" />}
                      {m.copyMarkdown}
                    </Button>
                    <Button type="button" size="sm" variant="secondary" onClick={exportHtml} data-testid="doc-export-html">
                      <Download className="mr-1 size-3.5" />
                      {m.exportHtml}
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => window.print()} aria-label={m.print}>
                      <Printer className="size-3.5" />
                    </Button>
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

              {/* Reading pane + optional sticky "On this page" TOC */}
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
                      className="max-h-[70vh] overflow-auto rounded-md border border-border bg-muted/40 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap"
                      data-testid="doc-md-view"
                    >
                      {activeDoc.markdown}
                    </pre>
                  )}

                  {/* Prev / Next document footer */}
                  {(prevDoc || nextDoc) && (
                    <nav
                      aria-label="Document pagination"
                      className="mt-8 grid gap-3 border-t border-border pt-4 sm:grid-cols-2"
                      data-testid="docs-prev-next"
                    >
                      <div>
                        {prevDoc && (
                          <button
                            type="button"
                            onClick={() => onSelect(prevDoc.id)}
                            onMouseEnter={() => onPrefetch?.(prevDoc.id)}
                            onFocus={() => onPrefetch?.(prevDoc.id)}
                            className="group flex w-full flex-col items-start rounded-lg border border-border bg-surface p-3 text-left transition-colors hover:border-primary/50 hover:bg-muted/40"
                            data-testid="docs-prev"
                          >
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground group-hover:text-primary">
                              <ArrowLeft className="size-3" aria-hidden />
                              {m.prevDoc}
                            </span>
                            <span className="mt-0.5 line-clamp-1 text-sm font-medium text-foreground">{prevDoc.title}</span>
                          </button>
                        )}
                      </div>
                      <div>
                        {nextDoc && (
                          <button
                            type="button"
                            onClick={() => onSelect(nextDoc.id)}
                            onMouseEnter={() => onPrefetch?.(nextDoc.id)}
                            onFocus={() => onPrefetch?.(nextDoc.id)}
                            className="group flex w-full flex-col items-end rounded-lg border border-border bg-surface p-3 text-right transition-colors hover:border-primary/50 hover:bg-muted/40"
                            data-testid="docs-next"
                          >
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground group-hover:text-primary">
                              {m.nextDoc}
                              <ArrowRight className="size-3" aria-hidden />
                            </span>
                            <span className="mt-0.5 line-clamp-1 text-sm font-medium text-foreground">{nextDoc.title}</span>
                          </button>
                        )}
                      </div>
                    </nav>
                  )}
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
