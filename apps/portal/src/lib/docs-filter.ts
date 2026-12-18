// Pure multi-filter helper for `/console/docs` (search text + language + multi-select domains).
import type { DocCategory, DocLanguage, DocMeta } from "../server/docs";

export type DocLanguageFilter = DocLanguage | "all";

export interface DocsFilterOptions {
  query?: string;
  language?: DocLanguageFilter;
  categories?: readonly DocCategory[];
  /**
   * When true and a single language (`es` or `en`) is selected, include untranslated
   * docs from the other language (those with no `pairedDocId`) as fallbacks instead of hiding them.
   */
  fallbackToCanonical?: boolean;
}

export function matchesLanguageFilter(
  doc: Pick<DocMeta, "language" | "pairedDocId">,
  language: DocLanguageFilter,
  fallbackToCanonical = false,
): boolean {
  if (language === "all") return true;
  if (doc.language === language) return true;
  return fallbackToCanonical && !doc.pairedDocId;
}

export function filterDocs(docs: readonly DocMeta[], opts: DocsFilterOptions): DocMeta[] {
  const language = opts.language ?? "all";
  const fallback = Boolean(opts.fallbackToCanonical);
  const selectedCategories = opts.categories && opts.categories.length > 0 ? new Set(opts.categories) : null;
  const q = (opts.query ?? "").trim().toLowerCase();

  return docs.filter((d) => {
    if (!matchesLanguageFilter(d, language, fallback)) return false;
    if (selectedCategories && !selectedCategories.has(d.category)) return false;
    if (q && !`${d.title} ${d.pathLabel} ${d.excerpt}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

export function countDocsByCategory(
  docs: readonly DocMeta[],
  language: DocLanguageFilter,
  opts?: { fallbackToCanonical?: boolean },
): Partial<Record<DocCategory, number>> {
  const fallback = Boolean(opts?.fallbackToCanonical);
  const counts: Partial<Record<DocCategory, number>> = {};
  for (const d of docs) {
    if (!matchesLanguageFilter(d, language, fallback)) continue;
    counts[d.category] = (counts[d.category] ?? 0) + 1;
  }
  return counts;
}
