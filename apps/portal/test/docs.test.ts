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

test("console docs enforce platform_owner vs partner visibility on list and direct read", () => {
  const ownerDocs = listConsoleDocs("platform_owner", PLATFORM_ROLE_PERMISSIONS.platform_owner);
  const partnerDocs = listConsoleDocs("partner", PLATFORM_ROLE_PERMISSIONS.partner);

  assert.ok(ownerDocs.some((d) => d.id === "project/financials/startup-investment-and-server-costs.md"));
  assert.ok(ownerDocs.some((d) => d.id === "project/business/platform-licensing-and-ventures.md"));
  assert.ok(ownerDocs.some((d) => d.id === "repo/deploy.md"));

  // Partner sees commercial, branding, demo, and pilot docs...
  assert.ok(partnerDocs.some((d) => d.id === "project/business/product-offering-and-client-presentation.md"));
  assert.ok(partnerDocs.some((d) => d.id === "project/business/naming-branding-and-domains.md"));
  assert.ok(partnerDocs.some((d) => d.id === "repo/demos/README.md"));

  // ...and never sees raw financials, deploy internals, or private licensing notes.
  assert.equal(partnerDocs.some((d) => d.category === "financials"), false);
  assert.equal(partnerDocs.some((d) => d.category === "technical"), false);
  assert.equal(partnerDocs.some((d) => d.id.includes("platform-licensing")), false);
  assert.equal(readConsoleDoc("project/financials/startup-investment-and-server-costs.md", "partner", PLATFORM_ROLE_PERMISSIONS.partner), null);
  assert.equal(readConsoleDoc("project/business/platform-licensing-and-ventures.md", "partner", PLATFORM_ROLE_PERMISSIONS.partner), null);
});
