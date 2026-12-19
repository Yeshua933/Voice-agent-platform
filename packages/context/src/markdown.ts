// Zero-dependency, XSS-safe GitHub-Flavored Markdown to HTML converter for in-app docs.
// Keeps all documentation authored in plain `.md` files and converts cleanly to HTML on demand.

export interface MarkdownRenderOptions {
  /** Optional hook to rewrite relative links (e.g. `../financials/README.md` -> `/console/docs?doc=...`). */
  resolveLink?: (href: string) => string | null;
}

export interface DocHeadingAnchor {
  id: string;
  level: 2 | 3;
  text: string;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

/** Strip YAML frontmatter if present and return the body plus simple string metadata. */
export function stripFrontmatter(markdown: string): { frontmatter: string; body: string } {
  const normalized = markdown.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) return { frontmatter: "", body: normalized };
  const end = normalized.indexOf("\n---\n", 4);
  if (end === -1) return { frontmatter: "", body: normalized };
  return { frontmatter: normalized.slice(4, end), body: normalized.slice(end + 5) };
}

/** Extract the first `# Heading` from a Markdown note, or fall back to a formatted filename. */
export function extractDocTitle(markdown: string, fallback: string): string {
  const { body } = stripFrontmatter(markdown);
  const match = body.match(/^#\s+(.+)$/m);
  return match ? match[1]!.trim() : fallback;
}

function stripInlineMarkdown(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .trim();
}

/** Extract H2/H3 heading anchors matching the exact `id="..."` attributes emitted by `markdownToHtml`. */
export function extractDocHeadingAnchors(markdown: string): DocHeadingAnchor[] {
  const { body } = stripFrontmatter(markdown);
  const lines = body.split("\n");
  const headings: DocHeadingAnchor[] = [];
  let inFence = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("```")) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = trimmed.match(/^(#{2,3})\s+(.+)$/);
    if (!match) continue;
    const level = match[1]!.length as 2 | 3;
    const rawText = match[2]!.trim();
    const id = slugify(rawText);
    const text = stripInlineMarkdown(rawText);
    if (id && text) {
      headings.push({ id, level, text });
    }
  }
  return headings;
}

function sanitizeHref(raw: string, resolveLink?: (href: string) => string | null): string | null {
  const href = raw.trim();
  if (!href) return null;
  if (/^(javascript|data|vbscript):/i.test(href)) return null;
  if (/^https?:\/\//i.test(href) || /^mailto:/i.test(href) || href.startsWith("#")) return href;
  if (resolveLink) {
    const rewritten = resolveLink(href);
    if (rewritten) return rewritten;
  }
  if (href.startsWith("/")) return href;
  return null;
}

function renderInline(raw: string, resolveLink?: (href: string) => string | null): string {
  // Protect inline code spans first so formatting inside backticks is never mangled.
  const codeSpans: string[] = [];
  let text = raw.replace(/`([^`\n]+)`/g, (_m, code: string) => {
    const idx = codeSpans.push(`<code>${escapeHtml(code)}</code>`) - 1;
    return `\u0000CODE${idx}\u0000`;
  });

  text = escapeHtml(text);

  // Markdown links: [label](href)
  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g, (_m, label: string, href: string) => {
    const safe = sanitizeHref(href.replace(/&amp;/g, "&"), resolveLink);
    if (!safe) return label;
    const external = /^https?:\/\//i.test(safe);
    const attrs = external ? ` target="_blank" rel="noopener noreferrer"` : "";
    return `<a href="${escapeHtml(safe)}"${attrs}>${label}</a>`;
  });

  // Obsidian wikilinks [[target|label]] or [[target]] rendered cleanly as inline text.
  text = text.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2").replace(/\[\[([^\]]+)\]\]/g, "$1");

  // Bold and italic
  text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");

  // Restore inline code spans
  text = text.replace(/\u0000CODE(\d+)\u0000/g, (_m, idx: string) => codeSpans[Number(idx)] ?? "");
  return text;
}

function parseTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((c) => c.trim());
}

function isTableSeparator(line: string): boolean {
  const cells = parseTableRow(line);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function columnAlign(sepCell: string): string {
  if (sepCell.startsWith(":") && sepCell.endsWith(":")) return ' style="text-align:center"';
  if (sepCell.endsWith(":")) return ' style="text-align:right"';
  return "";
}

/** Convert GitHub-Flavored Markdown into clean, XSS-safe HTML. */
export function markdownToHtml(markdown: string, options: MarkdownRenderOptions = {}): string {
  const { body } = stripFrontmatter(markdown);
  const lines = body.split("\n");
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!;
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code blocks (including ```mermaid)
    const fence = trimmed.match(/^```([\w-]*)/);
    if (fence) {
      const lang = fence[1] || "";
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i]!.trim().startsWith("```")) {
        codeLines.push(lines[i]!);
        i++;
      }
      if (i < lines.length) i++;
      const label = lang === "mermaid" ? '<div class="doc-code-lang">Diagram (Mermaid source)</div>' : lang ? `<div class="doc-code-lang">${escapeHtml(lang)}</div>` : "";
      out.push(`<div class="doc-code-block">${label}<pre><code class="language-${escapeHtml(lang || "text")}">${escapeHtml(codeLines.join("\n"))}</code></pre></div>`);
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push("<hr />");
      i++;
      continue;
    }

    // Headings H1-H4
    const heading = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      const level = heading[1]!.length;
      const rawText = heading[2]!.trim();
      const id = slugify(rawText);
      out.push(`<h${level} id="${escapeHtml(id)}">${renderInline(rawText, options.resolveLink)}</h${level}>`);
      i++;
      continue;
    }

    // Blockquotes
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i]!.trim().startsWith(">")) {
        quoteLines.push(lines[i]!.trim().replace(/^>\s?/, ""));
        i++;
      }
      out.push(`<blockquote><p>${renderInline(quoteLines.join(" "), options.resolveLink)}</p></blockquote>`);
      continue;
    }

    // GFM Tables
    if (line.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1]!)) {
      const headers = parseTableRow(line);
      const aligns = parseTableRow(lines[i + 1]!).map(columnAlign);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.trim() && lines[i]!.includes("|")) {
        rows.push(parseTableRow(lines[i]!));
        i++;
      }
      const thead = `<thead><tr>${headers.map((h, idx) => `<th${aligns[idx] ?? ""}>${renderInline(h, options.resolveLink)}</th>`).join("")}</tr></thead>`;
      const tbody = `<tbody>${rows
        .map((r) => `<tr>${headers.map((_, idx) => `<td${aligns[idx] ?? ""}>${renderInline(r[idx] ?? "", options.resolveLink)}</td>`).join("")}</tr>`)
        .join("")}</tbody>`;
      out.push(`<div class="doc-table-wrap"><table>${thead}${tbody}</table></div>`);
      continue;
    }

    // Unordered or task list
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i]!)) {
        const content = lines[i]!.replace(/^\s*[-*]\s+/, "");
        const task = content.match(/^\[(x|X| )\]\s+(.+)$/);
        if (task) {
          const checked = task[1]!.toLowerCase() === "x";
          items.push(
            `<li class="doc-task"><span class="doc-check" aria-label="${checked ? "done" : "pending"}">${checked ? "☑" : "☐"}</span><span>${renderInline(task[2]!, options.resolveLink)}</span></li>`,
          );
        } else {
          items.push(`<li>${renderInline(content, options.resolveLink)}</li>`);
        }
        i++;
      }
      out.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i]!)) {
        const content = lines[i]!.replace(/^\s*\d+\.\s+/, "");
        items.push(`<li>${renderInline(content, options.resolveLink)}</li>`);
        i++;
      }
      out.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    // Paragraph (collect consecutive plain lines)
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i]!.trim() &&
      !lines[i]!.trim().startsWith("#") &&
      !lines[i]!.trim().startsWith("```") &&
      !lines[i]!.trim().startsWith(">") &&
      !/^\s*[-*]\s+/.test(lines[i]!) &&
      !/^\s*\d+\.\s+/.test(lines[i]!) &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i]!.trim()) &&
      !(lines[i]!.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1]!))
    ) {
      para.push(lines[i]!.trim());
      i++;
    }
    if (para.length) out.push(`<p>${renderInline(para.join(" "), options.resolveLink)}</p>`);
  }

  return out.join("\n");
}

/** Wrap already-rendered safe HTML into a self-contained, print-friendly standalone HTML document. */
export function wrapStandaloneHtml(
  title: string,
  html: string,
  lang = "es",
  options?: { baseOrigin?: string },
): string {
  const origin = options?.baseOrigin ? options.baseOrigin.replace(/\/+$/, "") : "";
  const bodyHtml = origin
    ? html.replace(/href="(\/[^"]*)"/g, (_m, relPath: string) => `href="${escapeHtml(origin)}${relPath}"`)
    : html;

  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    :root { color-scheme: light dark; }
    body { font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; line-height: 1.6; max-width: 860px; margin: 2rem auto; padding: 0 1.25rem; color: #0f172a; background: #ffffff; }
    @media (prefers-color-scheme: dark) { body { color: #e2e8f0; background: #0f172a; } h1, hr, table, th, td, pre, blockquote { border-color: #334155; } th, pre, code { background: #1e293b; } blockquote, .doc-code-lang { color: #94a3b8; } a { color: #60a5fa; } }
    @media print { body { color: #0f172a; background: #ffffff; max-width: none; margin: 0; } }
    h1, h2, h3, h4 { line-height: 1.25; margin-top: 1.6em; margin-bottom: 0.5em; }
    h1 { font-size: 1.75rem; border-bottom: 1px solid #e2e8f0; padding-bottom: 0.4rem; }
    h2 { font-size: 1.3rem; }
    p, ul, ol, blockquote { margin: 0.75rem 0; }
    ul, ol { padding-left: 1.5rem; }
    li.doc-task { list-style: none; margin-left: -1.2rem; display: flex; gap: 0.5rem; }
    a { color: #2563eb; text-decoration: none; }
    a:hover { text-decoration: underline; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.9em; background: #f1f5f9; padding: 0.1rem 0.35rem; border-radius: 4px; overflow-wrap: anywhere; word-break: break-word; }
    pre { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 0.9rem; overflow-x: auto; max-width: 100%; }
    pre code { background: transparent; padding: 0; overflow-wrap: normal; word-break: normal; }
    .doc-code-lang { font-size: 0.75rem; color: #64748b; margin-bottom: 0.25rem; }
    blockquote { border-left: 3px solid #cbd5e1; padding: 0.25rem 1rem; color: #475569; margin-left: 0; }
    .doc-table-wrap { overflow-x: auto; margin: 1rem 0; }
    table { border-collapse: collapse; width: 100%; font-size: 0.92rem; }
    th, td { border: 1px solid #e2e8f0; padding: 0.5rem 0.65rem; text-align: left; }
    th { background: #f8fafc; font-weight: 600; }
    hr { border: 0; border-top: 1px solid #e2e8f0; margin: 1.5rem 0; }
  </style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}

/** Produce a self-contained, print-friendly standalone HTML document from Markdown. */
export function renderStandaloneHtml(title: string, markdown: string): string {
  return wrapStandaloneHtml(title, markdownToHtml(markdown));
}
