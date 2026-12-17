import { expect, test } from "@playwright/test";
import { DEMO_OWNER, signInByLink, sql } from "./helpers";

test("legacy owner environment cannot create a login through public sign-in", async ({ page }) => {
  const email = "founder@platform.test";
  await page.goto("/sign-in");
  await page.waitForLoadState("networkidle");
  await page.locator("#link-email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Check your email" })).toBeVisible();
  const [mail] = await sql<{ text: string }>("SELECT text FROM email_outbox WHERE to_email = $1 AND template = 'sign_in_link' ORDER BY id DESC LIMIT 1", [email]);
  await page.goto(mail!.text.match(/https?:\/\/\S+/)![0]);
  await expect(page.getByRole("alert")).toContainText("no account");
  expect(await sql('SELECT 1 FROM "user" WHERE email = $1', [email])).toEqual([]);
  expect(await sql("SELECT 1 FROM platform_staff WHERE email = $1", [email])).toEqual([]);
});

test("a revoked platform owner retains only their business access", async ({ page }) => {
  await sql("INSERT INTO platform_staff (email, role, added_by) VALUES ($1, 'platform_owner', 'test')", [DEMO_OWNER]);
  await sql("DELETE FROM platform_staff WHERE email = $1", [DEMO_OWNER]);
  await signInByLink(page, DEMO_OWNER);
  await expect(page).toHaveURL(/\/calls/);
  expect(await sql("SELECT 1 FROM platform_staff WHERE email = $1", [DEMO_OWNER])).toEqual([]);
});
