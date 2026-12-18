import assert from "node:assert/strict";
import { test } from "node:test";
import { extractDocHeadingAnchors, extractDocTitle, markdownToHtml, renderStandaloneHtml, stripFrontmatter, wrapStandaloneHtml } from "../src/index.js";

test("stripFrontmatter and extractDocTitle handle YAML headers cleanly", () => {
  const md = "---\naliases:\n  - test\n---\n\n# My Title\n\nBody text.";
  assert.equal(stripFrontmatter(md).body.trim().startsWith("# My Title"), true);
  assert.equal(extractDocTitle(md, "Fallback"), "My Title");
  assert.equal(extractDocTitle("No heading here", "Fallback"), "Fallback");
});

test("markdownToHtml renders tables, checklists, code blocks, and rewrites relative links", () => {
  const md = [
    "# Heading",
    "",
    "See [Budget](financials/README.md) and **bold** `code`.",
    "",
    "| Item | Price |",
    "|---|---:|",
    "| Server | $12 |",
    "",
    "- [x] Deployed",
    "- [ ] Live call",
    "",
    "```sh",
    "echo hi",
    "```",
  ].join("\n");

  const html = markdownToHtml(md, {
    resolveLink: (href) => (href.endsWith(".md") ? `/console/docs?doc=${encodeURIComponent(href)}` : null),
  });
  assert.match(html, /<h1 id="heading">Heading<\/h1>/);
  assert.match(html, /href="\/console\/docs\?doc=financials%2FREADME\.md"/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /<code>code<\/code>/);
  assert.match(html, /<table><thead><tr><th>Item<\/th><th style="text-align:right">Price<\/th><\/tr><\/thead>/);
  assert.match(html, /☑/);
  assert.match(html, /☐/);
  assert.match(html, /<pre><code class="language-sh">echo hi<\/code><\/pre>/);
});

test("markdownToHtml neutralizes script tags and javascript: URLs", () => {
  const html = markdownToHtml("Hello <script>alert(1)</script> [click](javascript:alert(2))");
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /javascript:/i);
});

test("renderStandaloneHtml wraps rendered content in a complete HTML5 document", () => {
  const doc = renderStandaloneHtml("Demo Guide", "# Demo Guide\n\nReady to share.");
  assert.match(doc, /^<!doctype html>/);
  assert.match(doc, /<title>Demo Guide<\/title>/);
  assert.match(doc, /<h1 id="demo-guide">Demo Guide<\/h1>/);
});

test("wrapStandaloneHtml rewrites root-relative doc links when baseOrigin is provided", () => {
  const inner = '<p><a href="/console/docs?doc=project%2FREADME.md">Home</a> <a href="#top">Top</a> <a href="https://example.com">Ext</a></p>';
  const standalone = wrapStandaloneHtml("Test", inner, "es", { baseOrigin: "https://voice.whitetower.app/" });
  assert.match(standalone, /<html lang="es">/);
  assert.match(standalone, /href="https:\/\/voice\.whitetower\.app\/console\/docs\?doc=project%2FREADME\.md"/);
  assert.match(standalone, /href="#top"/);
  assert.match(standalone, /href="https:\/\/example\.com"/);
});

test("extractDocHeadingAnchors extracts H2/H3 anchors matching markdownToHtml and skips fenced code", () => {
  const md = [
    "---",
    "status: active",
    "---",
    "# Main Title",
    "",
    "## First **Section**",
    "",
    "```md",
    "## Not A Heading",
    "```",
    "",
    "### Deep `API` Dive",
    "",
    "#### Ignored H4",
  ].join("\n");

  const headings = extractDocHeadingAnchors(md);
  assert.deepEqual(headings, [
    { id: "first-section", level: 2, text: "First Section" },
    { id: "deep-api-dive", level: 3, text: "Deep API Dive" },
  ]);

  const html = markdownToHtml(md);
  for (const h of headings) {
    assert.ok(html.includes(`id="${h.id}"`), `Expected HTML to contain id="${h.id}"`);
  }
});
