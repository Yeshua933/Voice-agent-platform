import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { canonicalDocKey, extractDocHeadings } from "../src/lib/doc-keys";

describe("doc-keys helpers", () => {
  test("canonicalDocKey unifies English and Spanish pairs into one discussion key", () => {
    assert.equal(
      canonicalDocKey("project/operations/client-onboarding-sop.md"),
      canonicalDocKey("project/operations/client-onboarding-sop.es.md"),
    );
    assert.equal(
      canonicalDocKey("project/operations/client-onboarding-sop.md"),
      "project/operations/client-onboarding-sop",
    );
    assert.equal(
      canonicalDocKey("help/01-getting-started.en.md"),
      canonicalDocKey("help/01-getting-started.es.md"),
    );
    assert.equal(canonicalDocKey("repo/demos/README.md"), canonicalDocKey("repo/demos/README.es.md"));
  });

  test("extractDocHeadings pulls H2/H3 titles and skips frontmatter and code fences", () => {
    const md = `---
lang: es
source_hash: 12345678
---

# Top Title

## First Section

Some intro text.

\`\`\`markdown
## Heading Inside Code Block
### Another Ignored Heading
\`\`\`

### Sub-section with **bold** and [link](other.md)

## Second Section
`;
    assert.deepEqual(extractDocHeadings(md), [
      "First Section",
      "Sub-section with bold and link",
      "Second Section",
    ]);
  });
});
