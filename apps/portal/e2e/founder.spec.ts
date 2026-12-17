import { expect, test } from "@playwright/test";
import { sql } from "./helpers";

for (const founder of [true, false]) {
  test(founder ? "first founder link opens the console" : "unlisted email cannot register through sign-in", async ({ page }) => {
    const email = founder ? "founder@platform.test" : "other@platform.test";
    const account = () => sql('SELECT "emailVerified" FROM "user" WHERE email = $1', [email]);
    const staff = () => sql("SELECT role FROM platform_staff WHERE email = $1", [email]);
    expect(await account()).toEqual([]);
    await page.goto("/sign-in");
    await page.waitForLoadState("networkidle");
    await page.locator("#link-email").fill(email);
    await page.getByRole("button", { name: "Email me a sign-in link" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Check your email" })).toBeVisible();
    expect(await staff()).toEqual([]);
    expect(await account()).toEqual(founder ? [{ emailVerified: false }] : []);
    const [mail] = await sql<{ text: string }>("SELECT text FROM email_outbox WHERE to_email = $1 AND template = 'sign_in_link' ORDER BY id DESC LIMIT 1", [email]);
    await page.goto(mail!.text.match(/https?:\/\/\S+/)![0]);
    if (founder) {
      await expect(page).toHaveURL(/\/console\/businesses/);
      expect(await account()).toEqual([{ emailVerified: true }]);
      expect(await staff()).toEqual([{ role: "platform_owner" }]);
    } else {
      await expect(page.getByRole("alert")).toContainText("no account");
      expect(await account()).toEqual([]);
      expect(await staff()).toEqual([]);
    }
  });
}
