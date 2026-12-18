// Isomorphic Markdown metadata, bilingual pairing, canonical doc key, and heading extraction utilities.
import type { DocLanguage } from "./types.js";

/**
 * Normalize a doc ID into its language-neutral canonical key so English and Spanish pairs
 * share one discussion thread and feedback count.
 */
export function canonicalDocKey(docId: string): string {
  return String(docId ?? "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/\.(en|es)\.md$/i, "")
    .replace(/\.md$/i, "");
}

/** Parse simple YAML frontmatter key/value metadata and return the remaining Markdown body. */
export function parseFrontmatter(markdown: string): { meta: Record<string, string>; body: string } {
  const match = String(markdown ?? "").match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { meta: {}, body: String(markdown ?? "") };
  const meta: Record<string, string> = {};
  for (const line of match[1]!.split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (kv) meta[kv[1]!.trim().toLowerCase()] = kv[2]!.trim().replace(/^['"]|['"]$/g, "");
  }
  return { meta, body: markdown.slice(match[0].length) };
}

/** Detect document language from filename suffix (`.es.md` / `.en.md`) or YAML frontmatter `lang:`. */
export function detectDocLanguage(pathLabel: string, markdown: string): DocLanguage {
  const lower = pathLabel.toLowerCase();
  if (lower.endsWith(".es.md")) return "es";
  if (lower.endsWith(".en.md")) return "en";
  const { meta } = parseFrontmatter(markdown);
  const code = (meta.lang ?? meta.language ?? "").toLowerCase();
  if (code.startsWith("es")) return "es";
  if (code.startsWith("en")) return "en";
  return "en";
}

/** Resolve the sibling EN <-> ES doc ID if present in `visibleIds`. */
export function getPairedDocId(id: string, visibleIds: ReadonlySet<string>): string | null {
  if (/\.es\.md$/i.test(id)) {
    const enExplicit = id.replace(/\.es\.md$/i, ".en.md");
    if (visibleIds.has(enExplicit)) return enExplicit;
    const enPlain = id.replace(/\.es\.md$/i, ".md");
    if (visibleIds.has(enPlain)) return enPlain;
    return null;
  }
  if (/\.en\.md$/i.test(id)) {
    const esSibling = id.replace(/\.en\.md$/i, ".es.md");
    return visibleIds.has(esSibling) ? esSibling : null;
  }
  if (/\.md$/i.test(id)) {
    const esSibling = id.replace(/\.md$/i, ".es.md");
    return visibleIds.has(esSibling) ? esSibling : null;
  }
  return null;
}

/** Extract a concise plain-text excerpt from `**One-line:**` / `**En una línea:**` or the first paragraph. */
export function makeDocExcerpt(markdown: string, maxLength = 160): string {
  const oneLine = markdown.match(/\*\*(?:One-line|En una línea):\*\*\s*(.+)/i);
  if (oneLine) return oneLine[1]!.replace(/[*_`[\]]/g, "").slice(0, maxLength);
  const { body } = parseFrontmatter(markdown);
  const cleaned = body.replace(/^#.+$/gm, "").trim();
  const firstPara = cleaned
    .split(/\n\s*\n/)
    .find((p) => p.trim() && !p.trim().startsWith("|") && !p.trim().startsWith("```"));
  return (firstPara ?? "").replace(/\s+/g, " ").replace(/[*_`[\]]/g, "").slice(0, maxLength);
}

/**
 * Extract human-readable H2/H3 section headings from a Markdown document for optional
 * section tagging on comments/questions, ignoring YAML frontmatter and fenced code blocks.
 */
export function extractDocHeadings(markdown: string, limit = 30): string[] {
  const { body } = parseFrontmatter(markdown);
  const headings: string[] = [];
  let inFence = false;

  for (const rawLine of body.split(/\r?\n/)) {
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
