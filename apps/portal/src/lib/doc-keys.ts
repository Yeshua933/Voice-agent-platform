// Shared isomorphic helpers for canonical doc keys (unifying EN + ES pairs) and section headings.

/**
 * Normalize a console doc ID into its language-neutral canonical key so English and Spanish
 * pairs share one discussion thread.
 * Examples:
 * - `project/operations/client-onboarding-sop.md` -> `project/operations/client-onboarding-sop`
 * - `project/operations/client-onboarding-sop.es.md` -> `project/operations/client-onboarding-sop`
 * - `help/01-getting-started.en.md` -> `help/01-getting-started`
 */
export function canonicalDocKey(docId: string): string {
  return String(docId ?? "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/\.(en|es)\.md$/i, "")
    .replace(/\.md$/i, "");
}

/**
 * Extract human-readable H2/H3 section headings from a Markdown document for optional
 * section tagging on comments/questions, ignoring YAML frontmatter and fenced code blocks.
 */
export function extractDocHeadings(markdown: string, limit = 30): string[] {
  const withoutFrontmatter = String(markdown ?? "").replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
  const headings: string[] = [];
  let inFence = false;

  for (const rawLine of withoutFrontmatter.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (/^```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = line.match(/^#{2,3}\s+(.+?)\s*#*$/);
    if (!match) continue;
    const clean = match[1]!
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[*_`~]/g, "")
      .trim();
    if (clean && !headings.includes(clean)) {
      headings.push(clean);
      if (headings.length >= limit) break;
    }
  }

  return headings;
}
