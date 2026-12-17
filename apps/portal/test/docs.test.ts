import assert from "node:assert/strict";
import { test } from "node:test";
import { PLATFORM_ROLE_PERMISSIONS } from "../src/lib/access";
import { listConsoleDocs, listHelpDocs, readConsoleDoc, readHelpDoc } from "../src/server/docs";

test("customer help docs stay localized and block path traversal", () => {
  const es = listHelpDocs("es-MX");
  const en = listHelpDocs("en-US");
  assert.ok(es.length >= 4);
  assert.equal(es.length, en.length);
  assert.ok(es.every((d) => d.pathLabel.endsWith(".es.md")));
  assert.ok(en.every((d) => d.pathLabel.endsWith(".en.md")));

  const guide = readHelpDoc(es[0]!.id, "es-MX");
  assert.ok(guide?.html.includes("<h1"));
  assert.ok(guide?.standaloneHtml.startsWith("<!doctype html>"));
  assert.equal(readHelpDoc("../costs", "es-MX"), null);
  assert.equal(readHelpDoc("../../README", "en-US"), null);
});

test("console docs map startup domains cleanly, exclude private/, and enforce partner visibility", () => {
  const ownerDocs = listConsoleDocs("platform_owner", PLATFORM_ROLE_PERMISSIONS.platform_owner);
  const partnerDocs = listConsoleDocs("partner", PLATFORM_ROLE_PERMISSIONS.partner);

  assert.ok(ownerDocs.some((d) => d.id === "project/financials/startup-investment-and-server-costs.md" && d.category === "financials"));
  assert.ok(ownerDocs.some((d) => d.id === "project/technical/production-readiness.md" && d.category === "technical"));
  assert.ok(ownerDocs.some((d) => d.id === "repo/deploy.md" && d.category === "technical"));

  // Private founder-only Vault notes (`private/`) must never be synced into the app repository.
  assert.equal(ownerDocs.some((d) => d.id.startsWith("project/private/")), false);
  assert.equal(ownerDocs.some((d) => d.id.includes("platform-licensing")), false);
  assert.equal(ownerDocs.some((d) => d.id.includes("us-wellness-growth-venture")), false);

  // Partner sees business, product, design, marketing, operations, legal, and demo docs...
  assert.ok(partnerDocs.some((d) => d.id === "project/business/README.md" && d.category === "business"));
  assert.ok(partnerDocs.some((d) => d.id === "project/product/platform-overview.md" && d.category === "product"));
  assert.ok(partnerDocs.some((d) => d.id === "project/design/naming-and-domains.md" && d.category === "design"));
  assert.ok(partnerDocs.some((d) => d.id === "project/marketing/client-presentation-and-offering.md" && d.category === "marketing"));
  assert.ok(partnerDocs.some((d) => d.id === "project/operations/client-onboarding-sop.md" && d.category === "operations"));
  assert.ok(partnerDocs.some((d) => d.id === "project/legal/privacy-and-call-consent.md" && d.category === "legal"));
  assert.ok(partnerDocs.some((d) => d.id === "repo/demos/README.md" && d.category === "operations"));

  // ...and never sees raw financials, technical internals, ACTIVE/BACKLOG, or private notes.
  assert.equal(partnerDocs.some((d) => d.category === "financials"), false);
  assert.equal(partnerDocs.some((d) => d.category === "technical"), false);
  assert.equal(partnerDocs.some((d) => d.id === "project/ACTIVE.md" || d.id === "project/BACKLOG.md"), false);
  assert.equal(readConsoleDoc("project/financials/startup-investment-and-server-costs.md", "partner", PLATFORM_ROLE_PERMISSIONS.partner), null);
  assert.equal(readConsoleDoc("project/technical/production-readiness.md", "partner", PLATFORM_ROLE_PERMISSIONS.partner), null);
  assert.equal(readConsoleDoc("repo/deploy.md", "partner", PLATFORM_ROLE_PERMISSIONS.partner), null);
});
