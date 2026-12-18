// Reusable Markdown <-> HTML documentation viewer used by both `/help` and `/console/docs`.
import { AlertTriangle, Check, ChevronDown, ChevronRight, Code2, Copy, Download, Eye, FileText, Info, Printer, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { countDocsByCategory, filterDocs, type DocLanguageFilter } from "../../lib/docs-filter";
import { cn } from "../../lib/utils";
import { docsMessages as m } from "../../messages/docs";
import type { DocCategory, DocDetail, DocMeta } from "../../server/docs";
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

export function DocViewer({
  title,
  subtitle,
  hint,
  docs,
  activeId,
  activeDoc,
  loading,
  grouped = false,
  initialLanguage,
  onSelect,
  testId,
}: {
  title: string;
  subtitle: string;
  hint?: string;
  docs: DocMeta[];
  activeId: string | undefined;
  activeDoc: DocDetail | null | undefined;
  loading: boolean;
  grouped?: boolean;
  initialLanguage?: DocLanguageFilter;
  onSelect: (id: string) => void;
  testId: string;
}) {
  const defaultLang: DocLanguageFilter = grouped ? (initialLanguage ?? "en") : "all";
  const [query, setQuery] = useState("");
  const [langFilter, setLangFilter] = useState<DocLanguageFilter>(defaultLang);
  const [selectedDomains, setSelectedDomains] = useState<DocCategory[]>([]);
  const [mode, setMode] = useState<"html" | "markdown">("html");
  const [copied, setCopied] = useState(false);
  const [collapsed, setCollapsed] = useState<Partial<Record<DocCategory, boolean>>>({ customer_help: true });

  const toggleSection = (cat: DocCategory) => {
    setCollapsed((prev) => ({ ...prev, [cat]: !prev[cat] }));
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

  const filtered = useMemo(
    () => filterDocs(docs, { query, language: langFilter, categories: selectedDomains, fallbackToCanonical: useFallback }),
    [docs, langFilter, query, selectedDomains, useFallback],
  );

  const hasActiveFilters = query.trim().length > 0 || selectedDomains.length > 0 || (grouped && langFilter !== defaultLang);

  const sections = useMemo(() => {
    if (!grouped) return [{ category: "customer_help" as DocCategory, items: filtered }];
    return CATEGORY_ORDER.map((cat) => ({
      category: cat,
      items: filtered.filter((d) => d.category === cat),
    })).filter((s) => s.items.length > 0);
  }, [filtered, grouped]);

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
    const blob = new Blob([activeDoc.standaloneHtml], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = activeDoc.id.replace(/[^a-z0-9_-]+/gi, "-").replace(/^-|-$/g, "") || "document";
    a.href = url;
    a.download = `${safeName}.html`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(m.exported);
  };

  return (
    <section className="space-y-4" data-testid={testId}>
      <div>
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      </div>

      <div className="grid gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <aside className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={m.searchPlaceholder}
              className="w-full pl-8"
              data-testid="docs-search"
            />
          </div>

          {grouped && langCounts.hasEs && (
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
          )}

          {grouped && availableDomains.length > 1 && (
            <div className="space-y-1.5" role="group" aria-label={m.domainFilter.label} data-testid="docs-domain-filter">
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
              {hasActiveFilters && (
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>{m.domainFilter.showing(filtered.length, langCounts[langFilter])}</span>
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline"
                    data-testid="docs-clear-filters"
                  >
                    <X className="size-3" aria-hidden />
                    {m.domainFilter.clear}
                  </button>
                </div>
              )}
            </div>
          )}

          <Card className="max-h-[65vh] overflow-y-auto p-2">
            {filtered.length === 0 ? (
              <p className="px-2 py-4 text-center text-xs text-muted-foreground">{m.emptyList}</p>
            ) : (
              <div className="space-y-2">
                {sections.map((section) => {
                  const hasActive = section.items.some((d) => d.id === activeId);
                  const isCollapsed =
                    grouped &&
                    !query.trim() &&
                    selectedDomains.length === 0 &&
                    !hasActive &&
                    Boolean(collapsed[section.category]);
                  return (
                    <div key={section.category} className="space-y-1">
                      {grouped && (
                        <button
                          type="button"
                          onClick={() => toggleSection(section.category)}
                          className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                          aria-expanded={!isCollapsed}
                        >
                          <span className="flex items-center gap-1">
                            {isCollapsed ? (
                              <ChevronRight className="size-3 shrink-0" aria-hidden />
                            ) : (
                              <ChevronDown className="size-3 shrink-0" aria-hidden />
                            )}
                            {m.categories[section.category]}
                          </span>
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium tabular-nums">
                            {section.items.length}
                          </span>
                        </button>
                      )}
                      {!isCollapsed && (
                        <ul className="space-y-0.5">
                          {section.items.map((doc) => {
                            const selected = doc.id === activeId;
                            return (
                              <li key={doc.id}>
                                <button
                                  type="button"
                                  onClick={() => onSelect(doc.id)}
                                  className={cn(
                                    "flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors",
                                    selected ? "bg-primary/10 font-medium text-primary" : "text-foreground hover:bg-muted/60",
                                  )}
                                  data-testid={`doc-item-${doc.id}`}
                                >
                                  <FileText className="mt-0.5 size-3.5 shrink-0 opacity-70" aria-hidden />
                                  <span className="min-w-0 flex-1 leading-snug">{doc.title}</span>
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
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </aside>

        <Card className="min-w-0 p-4 sm:p-6">
          {loading ? (
            <p className="text-sm text-muted-foreground">{m.loading}</p>
          ) : !activeDoc ? (
            <p className="text-sm text-muted-foreground">{m.selectPrompt}</p>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  {grouped && (
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                      {m.categories[activeDoc.category]}
                    </span>
                  )}
                  <span className="rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[11px] text-muted-foreground">
                    {m.sources[activeDoc.source]}
                  </span>
                  <span className="rounded-full border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">
                    {m.langBadge[activeDoc.language]}
                  </span>
                  {activeDoc.pairedDocId && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextLang = activeDoc.language === "es" ? "en" : "es";
                        setLangFilter(nextLang);
                        onSelect(activeDoc.pairedDocId!);
                      }}
                      className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/15"
                      data-testid="doc-switch-paired-lang"
                    >
                      {activeDoc.language === "es" ? m.switchToEn : m.switchToEs}
                    </button>
                  )}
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
            </div>
          )}
        </Card>
      </div>
    </section>
  );
}
