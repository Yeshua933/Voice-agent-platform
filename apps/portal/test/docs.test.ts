import assert from "node:assert/strict";
import { test } from "node:test";
import { PLATFORM_ROLE_PERMISSIONS } from "../src/lib/access";
import { countDocsByCategory, filterDocs } from "../src/lib/docs-filter";
import {
  buildDocBreadcrumbs,
  buildFolderTree,
  flattenNavOrder,
  formatFolderName,
  isLeafFolder,
  pickQuickSpine,
} from "../src/lib/docs-tree";
import { clearDocsCache, listConsoleDocs, listHelpDocs, readConsoleDoc, readHelpDoc, toWireDoc } from "../src/server/docs";

test("customer help docs stay localized and block path traversal", () => {
  const es = listHelpDocs("es-MX");
  const en = listHelpDocs("en-US");
  assert.ok(es.length >= 5);
  assert.equal(es.length, en.length);
  assert.ok(es.some((d) => d.id === "05-dashboard-and-account"));
  assert.ok(en.some((d) => d.id === "05-dashboard-and-account"));
  assert.ok(es.every((d) => d.pathLabel.endsWith(".es.md")));
  assert.ok(en.every((d) => d.pathLabel.endsWith(".en.md")));

  const guide = readHelpDoc(es[0]!.id, "es-MX");
  assert.ok(guide?.html.includes("<h1"));
  assert.ok(guide?.standaloneHtml.startsWith("<!doctype html>"));
  assert.equal(readHelpDoc("../costs", "es-MX"), null);
  assert.equal(readHelpDoc("../../README", "en-US"), null);
});

test("console docs sort README first, include CHANGELOG, exclude private/, and enforce partner visibility", () => {
  const ownerDocs = listConsoleDocs("platform_owner", PLATFORM_ROLE_PERMISSIONS.platform_owner);
  const partnerDocs = listConsoleDocs("partner", PLATFORM_ROLE_PERMISSIONS.partner);

  // Project map opens first for both owners and partners.
  assert.equal(ownerDocs[0]?.id, "project/README.md");
  assert.equal(partnerDocs[0]?.id, "project/README.md");

  assert.ok(ownerDocs.some((d) => d.id === "repo/CHANGELOG.md" && d.category === "overview"));
  assert.ok(ownerDocs.some((d) => d.id === "project/financials/startup-investment-and-server-costs.md" && d.category === "financials"));
  assert.ok(ownerDocs.some((d) => d.id === "project/technical/production-readiness.md" && d.category === "technical"));
  assert.ok(ownerDocs.some((d) => d.id === "repo/deploy.md" && d.category === "technical"));

  // Language metadata lets /console/docs filter out Spanish (.es.md) docs cleanly.
  const esDocs = ownerDocs.filter((d) => d.language === "es");
  const enDocs = ownerDocs.filter((d) => d.language === "en");
  assert.ok(esDocs.length >= 5);
  assert.ok(esDocs.every((d) => d.pathLabel.endsWith(".es.md")));
  assert.equal(enDocs.some((d) => d.pathLabel.endsWith(".es.md")), false);
  assert.ok(enDocs.some((d) => d.id === "project/README.md"));

  // Private founder-only Vault notes (`private/`) must never be synced into the app repository.
  assert.equal(ownerDocs.some((d) => d.id.startsWith("project/private/")), false);
  assert.equal(ownerDocs.some((d) => d.id.includes("platform-licensing")), false);
  assert.equal(ownerDocs.some((d) => d.id.includes("us-wellness-growth-venture")), false);

  // Partner sees business, product, design, marketing, operations, legal, and demo docs (both EN and ES)...
  assert.ok(partnerDocs.some((d) => d.id === "project/business/README.md" && d.category === "business"));
  assert.ok(partnerDocs.some((d) => d.id === "project/product/platform-overview.md" && d.category === "product"));
  assert.ok(partnerDocs.some((d) => d.id === "project/design/naming-and-domains.md" && d.category === "design"));
  assert.ok(partnerDocs.some((d) => d.id === "project/marketing/client-presentation-and-offering.md" && d.category === "marketing"));
  assert.ok(partnerDocs.some((d) => d.id === "project/operations/client-onboarding-sop.md" && d.category === "operations"));
  assert.ok(partnerDocs.some((d) => d.id === "project/legal/privacy-and-call-consent.md" && d.category === "legal"));
  assert.ok(partnerDocs.some((d) => d.id === "repo/demos/README.md" && d.category === "operations"));
  assert.ok(partnerDocs.some((d) => d.id === "repo/demos/README.es.md" && d.category === "operations" && d.language === "es"));

  // ...and never sees raw financials, technical internals, ACTIVE/BACKLOG, CHANGELOG, or private notes (in EN or ES).
  assert.equal(partnerDocs.some((d) => d.category === "financials"), false);
  assert.equal(partnerDocs.some((d) => d.category === "technical"), false);
  assert.equal(partnerDocs.some((d) => d.id === "project/ACTIVE.md" || d.id === "project/BACKLOG.md" || d.id === "repo/CHANGELOG.md"), false);
  assert.equal(readConsoleDoc("project/financials/startup-investment-and-server-costs.md", "partner", PLATFORM_ROLE_PERMISSIONS.partner), null);
  assert.equal(readConsoleDoc("project/financials/startup-investment-and-server-costs.es.md", "partner", PLATFORM_ROLE_PERMISSIONS.partner), null);
  assert.equal(readConsoleDoc("project/technical/production-readiness.md", "partner", PLATFORM_ROLE_PERMISSIONS.partner), null);
  assert.equal(readConsoleDoc("project/technical/production-readiness.es.md", "partner", PLATFORM_ROLE_PERMISSIONS.partner), null);
  assert.equal(readConsoleDoc("repo/deploy.md", "partner", PLATFORM_ROLE_PERMISSIONS.partner), null);
  assert.equal(readConsoleDoc("repo/deploy.es.md", "partner", PLATFORM_ROLE_PERMISSIONS.partner), null);
});

test("docs translation layer tracks source_hash freshness and fallback filtering", () => {
  const docs = listConsoleDocs("platform_owner", PLATFORM_ROLE_PERMISSIONS.platform_owner);

  // Every paired Spanish Vault & repo doc matches its canonical English source_hash.
  const pairedEsDocs = docs.filter((d) => d.language === "es" && d.source !== "help");
  assert.ok(pairedEsDocs.length >= 35, `Expected at least 35 paired Spanish docs, got ${pairedEsDocs.length}`);
  for (const doc of pairedEsDocs) {
    assert.ok(doc.pairedDocId, `Expected pairedDocId for ${doc.id}`);
    assert.equal(doc.translationStatus, "fresh", `Expected fresh translationStatus for ${doc.id}`);
  }

  // Detail loader preserves translationStatus and resolves Spanish relative links.
  const techEs = readConsoleDoc("project/technical/README.es.md", "platform_owner", PLATFORM_ROLE_PERMISSIONS.platform_owner);
  assert.equal(techEs?.translationStatus, "fresh");
  assert.equal(techEs?.pairedDocId, "project/technical/README.md");
  assert.ok(techEs?.html.includes("production-readiness.es.md"));

  // Fallback mode in Spanish keeps all Spanish docs + EN-only docs without duplicating paired English docs.
  const esWithFallback = filterDocs(docs, { language: "es", fallbackToCanonical: true });
  assert.ok(esWithFallback.some((d) => d.id === "project/README.es.md"));
  assert.equal(esWithFallback.some((d) => d.id === "project/README.md"), false);
  assert.ok(esWithFallback.some((d) => d.id === "project/ACTIVE.md"));
  assert.ok(esWithFallback.some((d) => d.id === "repo/CHANGELOG.md"));

  const fallbackCounts = countDocsByCategory(docs, "es", { fallbackToCanonical: true });
  const totalFromCounts = Object.values(fallbackCounts).reduce((sum, n) => sum + (n ?? 0), 0);
  assert.equal(totalFromCounts, esWithFallback.length);
});

test("docs multi-filter combines language, multiple domains, and search text", () => {
  const docs = listConsoleDocs("platform_owner", PLATFORM_ROLE_PERMISSIONS.platform_owner);

  // English-only filter excludes all Spanish docs.
  const enOnly = filterDocs(docs, { language: "en" });
  assert.ok(enOnly.length > 0);
  assert.equal(enOnly.some((d) => d.language === "es"), false);

  // Multi-domain selection returns docs from both selected domains and nothing else.
  const marketingAndDesign = filterDocs(docs, { language: "en", categories: ["marketing", "design"] });
  assert.ok(marketingAndDesign.some((d) => d.category === "marketing"));
  assert.ok(marketingAndDesign.some((d) => d.category === "design"));
  assert.ok(marketingAndDesign.every((d) => d.category === "marketing" || d.category === "design"));

  // Combined search + multi-domain + language narrows accurately.
  const narrowed = filterDocs(docs, { language: "en", categories: ["operations", "legal"], query: "onboarding" });
  assert.ok(narrowed.some((d) => d.id === "project/operations/client-onboarding-sop.md"));
  assert.ok(narrowed.every((d) => d.category === "operations" || d.category === "legal"));

  // Category counts respect the selected language filter (including newly translated financials & technical docs).
  const esCounts = countDocsByCategory(docs, "es");
  assert.ok((esCounts.customer_help ?? 0) >= 5);
  assert.ok((esCounts.financials ?? 0) >= 3);
  assert.ok((esCounts.technical ?? 0) >= 12);
});

test("docs server cache serves repeat reads from memory and toWireDoc strips duplicate standaloneHtml", () => {
  clearDocsCache();
  const firstList = listConsoleDocs("platform_owner", PLATFORM_ROLE_PERMISSIONS.platform_owner);
  const secondList = listConsoleDocs("platform_owner", PLATFORM_ROLE_PERMISSIONS.platform_owner);
  assert.strictEqual(firstList, secondList, "repeat listConsoleDocs should hit in-memory cache");

  const fullDoc = readConsoleDoc("project/README.md", "platform_owner", PLATFORM_ROLE_PERMISSIONS.platform_owner);
  const cachedDoc = readConsoleDoc("project/README.md", "platform_owner", PLATFORM_ROLE_PERMISSIONS.platform_owner);
  assert.ok(fullDoc);
  assert.strictEqual(fullDoc, cachedDoc, "repeat readConsoleDoc should hit in-memory cache");

  const wire = toWireDoc(fullDoc);
  assert.ok(wire);
  assert.equal("standaloneHtml" in wire, false, "wire payload omits duplicate standaloneHtml");
  assert.equal(wire.html, fullDoc.html);
  assert.equal(wire.markdown, fullDoc.markdown);
});

test("docs-hub structural parity: tree metadata, Core Spine, folded indexes, breadcrumbs, TOC headings, and reading time", () => {
  const docs = listConsoleDocs("platform_owner", PLATFORM_ROLE_PERMISSIONS.platform_owner);
  const enDocs = filterDocs(docs, { language: "en" });

  // Core Spine picks Start, Active, Roadmap, Backlog, Changelog cleanly in order.
  const spine = pickQuickSpine(enDocs);
  assert.deepEqual(
    spine.map((s) => s.key),
    ["start", "active", "roadmap", "backlog", "changelog"],
  );
  assert.equal(spine[0]?.doc.baseId, "project/README");

  // Domain README folds into tree.indexDoc (not duplicated in tree.docs), and nested folders build cleanly.
  const techItems = enDocs.filter((d) => d.category === "technical");
  const techTree = buildFolderTree(techItems);
  assert.equal(techTree.indexDoc?.id, "project/technical/README.md");
  assert.equal(techTree.docs.some((d) => d.id === "project/technical/README.md"), false);
  const archFolder = techTree.children.find((c) => c.name === "architecture");
  assert.ok(archFolder, "expected nested architecture/ folder under technical/");
  assert.ok(archFolder.docs.length > 0 || archFolder.indexDoc);

  // Operations has both a multi-level nested folder (pilots -> fumifaster) and a leaf-collapsing folder (demos).
  const opsItems = enDocs.filter((d) => d.category === "operations");
  const opsTree = buildFolderTree(opsItems);
  const pilotsFolder = opsTree.children.find((c) => c.name === "pilots");
  assert.ok(pilotsFolder, "expected pilots/ subfolder under operations/");
  assert.equal(pilotsFolder.indexDoc?.id, "project/operations/pilots/README.md");
  const fumiFolder = pilotsFolder.children.find((c) => c.name === "fumifaster");
  assert.ok(fumiFolder, "expected nested pilots/fumifaster subfolder");
  assert.equal(fumiFolder.indexDoc?.id, "project/operations/pilots/fumifaster/README.md");
  assert.equal(isLeafFolder(fumiFolder), false, "fumifaster has sibling docs so it stays expandable");
  assert.ok(fumiFolder.docs.length >= 3);
  const demosFolder = opsTree.children.find((c) => c.name === "demos");
  assert.ok(demosFolder && isLeafFolder(demosFolder), "expected demos/ (README-only) to leaf-collapse");

  // Acronym-aware folder display names.
  assert.equal(formatFolderName("ai"), "AI");
  assert.equal(formatFolderName("client-onboarding-sop"), "Client Onboarding SOP");

  // Reading time + H2/H3 TOC headings on detail doc.
  const budgetDoc = readConsoleDoc(
    "project/financials/startup-investment-and-server-costs.md",
    "platform_owner",
    PLATFORM_ROLE_PERMISSIONS.platform_owner,
  );
  assert.ok(budgetDoc);
  assert.ok(budgetDoc.readingMinutes >= 1);
  assert.ok(budgetDoc.headings.length >= 2, "expected multiple H2/H3 TOC headings");
  for (const h of budgetDoc.headings) {
    assert.ok(budgetDoc.html.includes(`id="${h.id}"`), `TOC anchor #${h.id} must exist in rendered HTML`);
  }

  // Breadcrumbs link back to the domain README.
  const crumbs = buildDocBreadcrumbs(budgetDoc, enDocs, "Financials & server costs");
  assert.equal(crumbs[0]?.label, "Financials & server costs");
  assert.equal(crumbs[0]?.docId, "project/financials/README.md");
  assert.equal(crumbs[crumbs.length - 1]?.docId, null);

  // Flattened nav order visits quick spine first, then section index -> docs -> subfolders without duplicates.
  const nav = flattenNavOrder(spine, [{ category: "technical", items: techItems, tree: techTree }]);
  assert.equal(nav[0]?.id, "project/README.md");
  assert.equal(new Set(nav.map((d) => d.id)).size, nav.length);
});
