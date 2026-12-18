// Pure multi-filter helper for embedded docs portals (search text + language + multi-select domains + EN fallback).
import type { DocLanguageFilter, DocMeta } from "./types.js";

export interface DocsFilterOptions<TCategory extends string = string> {
  query?: string;
  language?: DocLanguageFilter;
  categories?: readonly TCategory[];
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

export function filterDocs<TCategory extends string, TSource extends string>(
  docs: readonly DocMeta<TCategory, TSource>[],
  opts: DocsFilterOptions<TCategory>,
): DocMeta<TCategory, TSource>[] {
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

export function countDocsByCategory<TCategory extends string, TSource extends string>(
  docs: readonly DocMeta<TCategory, TSource>[],
  language: DocLanguageFilter,
  opts?: { fallbackToCanonical?: boolean },
): Partial<Record<TCategory, number>> {
  const fallback = Boolean(opts?.fallbackToCanonical);
  const counts: Partial<Record<TCategory, number>> = {};
  for (const d of docs) {
    if (!matchesLanguageFilter(d, language, fallback)) continue;
    counts[d.category] = (counts[d.category] ?? 0) + 1;
  }
  return counts;
}
