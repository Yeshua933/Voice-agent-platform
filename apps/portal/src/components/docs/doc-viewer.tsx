// Reusable Markdown <-> HTML documentation viewer used by both `/help` and `/console/docs`.
import { Check, Code2, Copy, Download, Eye, FileText, Printer, Search } from "lucide-react";
import { useMemo, useState } from "react";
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
  onSelect: (id: string) => void;
  testId: string;
}) {
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"html" | "markdown">("html");
  const [copied, setCopied] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return docs;
    return docs.filter((d) => `${d.title} ${d.pathLabel} ${d.excerpt}`.toLowerCase().includes(q));
  }, [docs, query]);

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

          <Card className="max-h-[70vh] overflow-y-auto p-2">
            {filtered.length === 0 ? (
              <p className="px-2 py-4 text-center text-xs text-muted-foreground">{m.emptyList}</p>
            ) : (
              <div className="space-y-3">
                {sections.map((section) => (
                  <div key={section.category} className="space-y-1">
                    {grouped && (
                      <div className="px-2 pt-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {m.categories[section.category]}
                      </div>
                    )}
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
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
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
                <div className="min-w-0">
                  <div className="truncate text-xs text-muted-foreground">{activeDoc.pathLabel}</div>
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
