import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import {
  canonicalDocKey,
  countDocsByCategory,
  extractDocHeadings,
  filterDocs,
  toWireDoc,
} from "../src/index.js";
import { computeDocSourceHash, createDocsCatalog, createHelpCenter, walkMarkdown } from "../src/server.js";

let tempDir: string;

before(() => {
  tempDir = mkdtempSync(path.join(os.tmpdir(), "vap-docs-portal-"));
  mkdirSync(path.join(tempDir, "product"), { recursive: true });
  mkdirSync(path.join(tempDir, "finance"), { recursive: true });
  mkdirSync(path.join(tempDir, "help"), { recursive: true });

  const guideEn = `# Product Guide\n\n**One-line:** Core product capabilities.\n\n## Setup\nSee [Billing](../finance/billing.md).\n`;
  const hash = computeDocSourceHash(guideEn);
  writeFileSync(path.join(tempDir, "product/guide.md"), guideEn);
  writeFileSync(
    path.join(tempDir, "product/guide.es.md"),
    `---\nlang: es\nsource_hash: ${hash}\n---\n\n# Guía de Producto\n\n**En una línea:** Capacidades principales.\n\n## Configuración\nVer [Facturación](../finance/billing.md).\n`,
  );
  writeFileSync(
    path.join(tempDir, "finance/billing.md"),
    `# Billing\n\n**One-line:** Internal cost model.\n`,
  );
  writeFileSync(
    path.join(tempDir, "finance/billing.es.md"),
    `---\nlang: es\nsource_hash: 00000000\n---\n\n# Facturación\n\n**En una línea:** Modelo de costos.\n`,
  );
  writeFileSync(path.join(tempDir, "help/start.en.md"), `# Start\n\nWelcome.\n`);
  writeFileSync(path.join(tempDir, "help/start.es.md"), `# Inicio\n\nBienvenido.\n`);
});

after(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

describe("@vap/docs-portal reusable engine", () => {
  test("supports custom categories, RBAC filtering, bilingual links, and source_hash staleness", () => {
    type Cat = "product" | "finance";
    type Role = "admin" | "guest";

    const catalog = createDocsCatalog<Cat, "vault", Role, { adminOnly?: boolean }>({
      locateRoot: () => tempDir,
      categories: ["product", "finance"],
      scanEntries: (root) =>
        walkMarkdown(root)
          .filter((rel) => !rel.startsWith("help/"))
          .map((rel) => ({
            id: rel,
            absPath: path.join(root, rel),
            category: rel.startsWith("finance/") ? "finance" : "product",
            source: "vault",
            pathLabel: rel,
            meta: { adminOnly: rel.startsWith("finance/") },
          })),
      canSeeEntry: (entry, role) => role === "admin" || !entry.meta?.adminOnly,
      viewerCacheKey: (role) => role,
      docHref: (id) => `/custom-docs?doc=${encodeURIComponent(id)}`,
    });

    const adminDocs = catalog.listDocs("admin");
    const guestDocs = catalog.listDocs("guest");

    assert.equal(adminDocs.length, 4);
    assert.equal(guestDocs.length, 2);
    assert.equal(catalog.readDoc("finance/billing.md", "guest"), null);
    assert.equal(catalog.canAccessDocKey("finance/billing", "guest"), false);
    assert.equal(catalog.canAccessDocKey("product/guide", "guest"), true);

    // Fresh vs stale source_hash detection
    const freshEs = adminDocs.find((d) => d.id === "product/guide.es.md");
    const staleEs = adminDocs.find((d) => d.id === "finance/billing.es.md");
    assert.equal(freshEs?.translationStatus, "fresh");
    assert.equal(staleEs?.translationStatus, "stale");
    assert.equal(freshEs?.excerpt, "Capacidades principales.");

    // Bilingual link rewriting uses custom app docHref and resolves Spanish sibling when visible
    const adminGuideEs = catalog.readDoc("product/guide.es.md", "admin");
    assert.ok(adminGuideEs?.html.includes("/custom-docs?doc=finance%2Fbilling.es.md"));
    const wire = toWireDoc(adminGuideEs);
    assert.equal("standaloneHtml" in (wire ?? {}), false);

    // Guests cannot resolve links to restricted finance docs
    const guestGuideEs = catalog.readDoc("product/guide.es.md", "guest");
    assert.equal(guestGuideEs?.html.includes("/custom-docs?doc=finance"), false);
  });

  test("filters with EN fallback and jails help center slugs", () => {
    const help = createHelpCenter({
      locateHelpDir: () => path.join(tempDir, "help"),
      category: "help",
      source: "help",
    });
    assert.equal(help.listGuides("es-MX").length, 1);
    assert.equal(help.readGuide("start", "es-MX")?.title, "Inicio");
    assert.equal(help.readGuide("../finance/billing", "en-US"), null);

    const sampleDocs = [
      { id: "a.md", baseId: "a", title: "A", category: "p", source: "v", language: "en" as const, pairedDocId: "a.es.md", subfolders: [], isFolderIndex: false, readingMinutes: 1, pathLabel: "a.md", excerpt: "" },
      { id: "a.es.md", baseId: "a", title: "A ES", category: "p", source: "v", language: "es" as const, pairedDocId: "a.md", subfolders: [], isFolderIndex: false, readingMinutes: 1, pathLabel: "a.es.md", excerpt: "" },
      { id: "only-en.md", baseId: "only-en", title: "Only EN", category: "f", source: "v", language: "en" as const, pairedDocId: null, subfolders: [], isFolderIndex: false, readingMinutes: 1, pathLabel: "only-en.md", excerpt: "" },
    ];
    const esFallback = filterDocs(sampleDocs, { language: "es", fallbackToCanonical: true });
    assert.deepEqual(esFallback.map((d) => d.id), ["a.es.md", "only-en.md"]);
    assert.deepEqual(countDocsByCategory(sampleDocs, "es", { fallbackToCanonical: true }), { p: 1, f: 1 });
    assert.equal(canonicalDocKey("product/guide.es.md"), "product/guide");
    assert.deepEqual(extractDocHeadings("# H1\n## Sec A\n### Sec B\n"), ["Sec A", "Sec B"]);
  });
});
