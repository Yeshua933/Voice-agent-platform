// Admin console (P8–P11): feature switches, the kill switch, suspension, platform staff and
// branding. Every test puts the platform back the way it found it.
import { expect, test, type Page } from "@playwright/test";
import { ADMIN, DEMO_OWNER, OWNER, signIn, sql } from "./helpers";

test.describe.configure({ mode: "serial" });

async function openFeature(page: Page, tenantId: string, key: string) {
  await page.goto(`/console/businesses/${tenantId}`);
  await page.getByRole("tab", { name: "Features" }).click();
  return page.getByTestId("feature-row").filter({ hasText: key }).getByRole("switch");
}

async function setFeature(page: Page, tenantId: string, key: string, on: boolean, reason: string) {
  const sw = await openFeature(page, tenantId, key);
  await expect(sw).toHaveAttribute("aria-checked", on ? "false" : "true");
  await sw.click();
  await page.getByLabel("Reason").fill(reason);
  await page.getByRole("button", { name: on ? "Turn on" : "Turn off" }).click();
  await expect(sw).toHaveAttribute("aria-checked", on ? "true" : "false");
}

test("switching a feature off for one business hides it there only, and is audited", async ({ browser }) => {
  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, ADMIN);
  await setFeature(admin, "fumifaster", "follow_ups", false, "e2e: board off");

  const owner = await (await browser.newContext()).newPage();
  await signIn(owner, OWNER);
  await owner.goto("/calls");
  await expect(owner.locator('nav[aria-label="Main"]')).not.toContainText("Follow-ups");
  expect((await owner.goto("/follow-ups"))?.status()).toBe(404);
  const demo = await (await browser.newContext()).newPage();
  await signIn(demo, DEMO_OWNER);
  await demo.goto("/calls");
  await expect(demo.locator('nav[aria-label="Main"]')).toContainText("Follow-ups");

  const audit = await sql<{ action: string }>(`SELECT action FROM admin_audit WHERE subject_tenant_id = 'fumifaster' ORDER BY id DESC LIMIT 1`);
  expect(audit[0]!.action).toBe("feature_off:follow_ups (e2e: board off)");

  await setFeature(admin, "fumifaster", "follow_ups", true, "e2e: board back");
  await owner.goto("/calls");
  await expect(owner.locator('nav[aria-label="Main"]')).toContainText("Follow-ups");
});

test("the kill switch turns a feature off for every business, then lifts", async ({ browser }) => {
  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, ADMIN);
  await admin.goto("/console/features");
  const row = admin.getByTestId("catalog-row").filter({ hasText: "knowledge_gaps" });
  await row.getByTestId("kill-switch").click();
  await admin.getByLabel("Reason").fill("e2e kill");
  await admin.getByLabel("Type knowledge_gaps to confirm").fill("knowledge_gaps");
  await admin.getByRole("button", { name: "Turn off everywhere" }).click();
  await expect(row).toContainText("Off everywhere");

  for (const email of [OWNER, DEMO_OWNER]) {
    const p = await (await browser.newContext()).newPage();
    await signIn(p, email);
    await p.goto("/context");
    await expect(p.getByTestId("context-form")).toBeVisible();
    await expect(p.getByTestId("gaps-panel")).toHaveCount(0);
  }

  await row.getByTestId("kill-switch").click();
  await admin.getByLabel("Type knowledge_gaps to confirm").fill("knowledge_gaps");
  await admin.getByRole("button", { name: "Lift kill switch" }).click();
  await expect(row).not.toContainText("Off everywhere");
  const killed = await sql<{ killed: boolean }>(`SELECT killed FROM features WHERE key = 'knowledge_gaps'`);
  expect(killed[0]!.killed).toBe(false);
  const audit = await sql(`SELECT 1 FROM admin_audit WHERE action LIKE 'kill_switch_%:knowledge_gaps%'`);
  expect(audit.length).toBe(2);
});

test("suspending a business refuses its calls and shows its team a banner", async ({ browser }) => {
  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, ADMIN);
  await admin.goto("/console/businesses/demo");
  await admin.getByRole("tab", { name: "Danger zone" }).click();
  await admin.getByLabel("Reason (kept with the suspension)").fill("e2e suspension");
  await admin.getByLabel("Type Demo Plomería to confirm").fill("Demo Plomería");
  await admin.getByRole("button", { name: "Suspend business" }).click();
  await expect(admin.getByTestId("business-status")).toHaveText("Suspended");
  expect((await sql<{ t: string | null }>(`SELECT tenant_for_number('+15555550100') AS t`))[0]!.t).toBeNull();

  const demo = await (await browser.newContext()).newPage();
  await signIn(demo, DEMO_OWNER);
  await demo.goto("/calls");
  await expect(demo.getByTestId("suspended-banner")).toBeVisible();

  await admin.getByLabel("Type Demo Plomería to confirm").fill("Demo Plomería");
  await admin.getByRole("button", { name: "Unsuspend business" }).click();
  await expect(admin.getByTestId("business-status")).toHaveText("Active");
  expect((await sql<{ t: string | null }>(`SELECT tenant_for_number('+15555550100') AS t`))[0]!.t).toBe("demo");
});

test("support can look at a business but not change it", async ({ page }) => {
  await signIn(page, "support@platform.test");
  await page.goto("/console/businesses/fumifaster");
  await expect(page.getByRole("tab")).toHaveText(["Overview", "Features", "Users and roles", "Audit"]);
  await page.getByRole("tab", { name: "Features" }).click();
  const switches = page.getByTestId("feature-row").getByRole("switch");
  await expect(switches.first()).toBeDisabled();
  expect(await switches.evaluateAll((els) => els.every((e) => (e as HTMLButtonElement).disabled))).toBe(true);
});

test("platform staff changes are audited, and the last platform owner is protected", async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto("/console/team");
  await expect(page.getByTestId("staff-row").filter({ hasText: ADMIN })).toBeVisible();
  await expect(page.getByTestId("staff-row").filter({ hasText: ADMIN }).locator("select")).toHaveCount(0);
  await page.getByTestId("add-staff").click();
  await page.getByLabel("Email").fill("e2e-staff@platform.test");
  await page.getByRole("dialog").getByText("Support", { exact: true }).click();
  await page.getByRole("button", { name: "Save" }).click();
  const row = page.getByTestId("staff-row").filter({ hasText: "e2e-staff@platform.test" });
  await row.locator("select").selectOption("billing");
  await expect(row.locator("select")).toHaveValue("billing");
  await row.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(row).toHaveCount(0);

  await page.goto("/console/audit?action=e2e-staff");
  await expect(page.getByTestId("audit-row")).toHaveCount(3);
});

test("branding: unreadable colours are refused; a saved accent and logo apply to that business only", async ({ browser }) => {
  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, ADMIN);
  await setFeature(admin, "fumifaster", "branding", true, "e2e branding");

  const owner = await (await browser.newContext()).newPage();
  await signIn(owner, OWNER);
  await owner.goto("/settings/branding");
  await owner.getByTestId("accent-input").fill("#16a34a");
  await expect(owner.getByTestId("contrast")).toContainText("Too light");
  await expect(owner.getByTestId("save-branding")).toBeDisabled();
  await owner.getByTestId("accent-input").fill("#15803d");
  await owner.getByTestId("logo-file").setInputFiles({
    name: "logo.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="#15803d"/></svg>'),
  });
  await owner.getByTestId("save-branding").click();
  await expect.poll(async () => (await sql<{ a: string | null }>(`SELECT accent_color AS a FROM tenants WHERE id = 'fumifaster'`))[0]!.a).toBe("#15803d");
  await owner.goto("/calls");
  expect(await owner.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--primary").trim())).toBe("#15803d");
  await expect(owner.getByTestId("business-logo")).toBeVisible();

  const demo = await (await browser.newContext()).newPage();
  await signIn(demo, DEMO_OWNER);
  await demo.goto("/calls");
  expect(await demo.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--primary").trim())).toBe("#2563eb");
  expect((await demo.request.get("/api/branding/logo?t=fumifaster")).status()).toBe(404);

  await sql(`UPDATE tenants SET accent_color = NULL, logo_data = NULL WHERE id = 'fumifaster'`);
  await setFeature(admin, "fumifaster", "branding", false, "e2e branding done");
});

test("only a platform owner can assign a verified first owner to an empty business", async ({ page, browser }) => {
  const id = "empty-import";
  await sql("INSERT INTO tenants (id, name, slug, timezone) VALUES ($1, 'Imported', $1, 'America/Cancun')", [id]);
  await sql(`INSERT INTO organization (id, name, slug, "createdAt") VALUES ($1, 'Imported', $1, now())`, [id]);
  await sql("INSERT INTO onboarding (subject_tenant_id, stage, created_by, live_at) VALUES ($1, 'live', 'migration', now())", [id]);
  const support = await browser.newPage();
  await signIn(support, "support@platform.test");
  await support.goto(`/console/businesses/${id}`);
  await support.getByRole("tab", { name: "Users and roles" }).click();
  await expect(support.getByText("Who can sign in", { exact: false })).toBeVisible();
  await expect(support.getByTestId("first-owner")).toHaveCount(0);
  await support.close();
  await signIn(page, ADMIN);
  await page.goto("/console/onboarding");
  const row = page.locator(`[data-tenant="${id}"]`);
  page.once("dialog", (dialog) => dialog.dismiss());
  await row.getByRole("button", { name: "Move to setup" }).click();
  await expect(row.getByText("Live", { exact: true })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await row.getByRole("button", { name: "Move to setup" }).click();
  await expect(row).toContainText("Setting up");
  expect(await sql("SELECT 1 FROM admin_audit WHERE subject_tenant_id = $1 AND action = 'start_imported_setup'", [id])).toHaveLength(1);
  await page.goto(`/console/businesses/${id}`);
  await page.getByRole("tab", { name: "Users and roles" }).click();
  await page.getByLabel("Owner email").fill(ADMIN);
  await page.getByRole("button", { name: "Review assignment" }).click();
  expect(await sql('SELECT 1 FROM member WHERE "organizationId" = $1', [id])).toEqual([]);
  await page.getByRole("button", { name: "Assign owner" }).click();
  await expect(page.getByTestId("first-owner")).toHaveCount(0);
  expect(await sql('SELECT role FROM member WHERE "organizationId" = $1', [id])).toEqual([{ role: "owner" }]);
  expect(await sql("SELECT 1 FROM admin_audit WHERE subject_tenant_id = $1 AND action LIKE 'first_business_owner:%'", [id])).toHaveLength(1);
});
