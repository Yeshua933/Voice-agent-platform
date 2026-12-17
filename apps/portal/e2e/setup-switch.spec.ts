import { expect, test } from "@playwright/test";
import { OWNER, signIn, sql } from "./helpers";

test("changing businesses reloads setup and rejects a stale tab's draft", async ({ page, context }) => {
  await sql(`INSERT INTO member (id, "organizationId", "userId", role, "createdAt")
    VALUES ('setup-switch', 'demo', 'seed-owner-fumifaster', 'owner', now())`);
  try {
    await signIn(page, OWNER);
    await page.goto("/setup");
    await page.waitForLoadState("networkidle");
    await expect(page.locator("#w-name")).toBeVisible();
    const first = await page.locator("#w-name").inputValue();
    const other = first === "Fumifaster" ? "Demo Plomería" : "Fumifaster";
    const stale = await context.newPage();
    await stale.goto("/setup");
    await stale.waitForLoadState("networkidle");
    await stale.locator("#w-name").fill("Old tab draft");
    await page.locator("#w-name").fill("Unsaved changes");
    await page.getByTestId("business-switcher").first().click();
    await page.getByRole("menuitem").filter({ hasText: other }).click();
    await expect(page.locator("#w-name")).toHaveValue(other);
    await stale.getByTestId("wizard-next").click();
    await expect(stale.getByText(/active business changed/i)).toBeVisible();
    expect(await sql("SELECT 1 FROM context_versions WHERE profile->>'name' = 'Old tab draft'")).toEqual([]);
  } finally {
    await sql("DELETE FROM member WHERE id = 'setup-switch'");
  }
});
