// Pure multi-filter helper for `/console/docs` (search text + language + multi-select domains).
import type { DocCategory, DocLanguage, DocMeta } from "../server/docs";

export type DocLanguageFilter = DocLanguage | "all";

export interface DocsFilterOptions {
  query?: string;
  language?: DocLanguageFilter;
  categories?: readonly DocCategory[];
}

export function filterDocs(docs: readonly DocMeta[], opts: DocsFilterOptions): DocMeta[] {
  const language = opts.language ?? "all";
  const selectedCategories = opts.categories && opts.categories.length > 0 ? new Set(opts.categories) : null;
  const q = (opts.query ?? "").trim().toLowerCase();

  return docs.filter((d) => {
    if (language !== "all" && d.language !== language) return false;
    if (selectedCategories && !selectedCategories.has(d.category)) return false;
    if (q && !`${d.title} ${d.pathLabel} ${d.excerpt}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

export function countDocsByCategory(docs: readonly DocMeta[], language: DocLanguageFilter): Partial<Record<DocCategory, number>> {
  const counts: Partial<Record<DocCategory, number>> = {};
  for (const d of docs) {
    if (language !== "all" && d.language !== language) continue;
    counts[d.category] = (counts[d.category] ?? 0) + 1;
  }
  return counts;
}
