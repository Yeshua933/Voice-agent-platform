// Languages in the browser (billing plan B14): person, business and country default, browser
// language on signed-out pages, and the console staying in English. Uses its own business,
// "idioma"; the platform default for Mexico is put back at the end.
import { expect, test } from "@playwright/test";
import { ADMIN, createBusiness, signIn, signInByLink, sql } from "./helpers";

/** Open the account menu and pick a language (retried until the reloaded page is interactive). */
async function chooseLanguage(p: import("@playwright/test").Page, id: string) {
  await p.waitForLoadState("networkidle");
  await expect(async () => {
    await p.getByTestId("user-menu").click();
    await expect(p.getByTestId(id)).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await p.getByTestId(id).click();
  await p.waitForLoadState("load");
}

test.afterAll(async () => {
  await sql("DELETE FROM platform_settings WHERE key = 'country_locales'");
});

test("the language follows the person, the business, then the country; the console stays English", async ({ page, browser }) => {
  test.setTimeout(150_000);
  await signIn(page, ADMIN);
  await createBusiness(page, { id: "idioma", name: "Idioma Prueba", phone: "+529981110800", owner: "duena@idioma.test" });

  const ctx = await browser.newContext();
  const op = await ctx.newPage();
  const errors: string[] = [];
  op.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
  await signInByLink(op, "duena@idioma.test");

  // No language of its own: Mexico (from its phone number) → Spanish, rendered the same on the server.
  await expect(op.locator("html")).toHaveAttribute("lang", "es-MX");
  await expect(op.getByRole("navigation").getByText("Seguimientos").first()).toBeVisible();
  await op.goto("/settings/business");
  await op.waitForLoadState("networkidle");
  await expect(op.getByTestId("business")).toContainText("Sugerido por su número de teléfono y zona horaria: México");
  expect(errors.filter((e) => /hydrat|did not match/i.test(e)), errors.join("\n")).toHaveLength(0);

  // The person's own choice wins, and "Automatic" goes back.
  await chooseLanguage(op, "language-en-US");
  await expect(op.locator("html")).toHaveAttribute("lang", "en-US");
  await chooseLanguage(op, "language-auto");
  await expect(op.locator("html")).toHaveAttribute("lang", "es-MX");

  // The business's own language wins over the country default.
  await op.locator("#business-locale").selectOption("en-US");
  await op.getByRole("button", { name: "Guardar cambios" }).click();
  await op.waitForLoadState("load");
  await expect(op.locator("html")).toHaveAttribute("lang", "en-US");
  await sql("UPDATE tenants SET locale = NULL WHERE id = 'idioma'");

  // The platform default for Mexico changes businesses that have not chosen.
  await page.goto("/console/languages");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Language for MX").selectOption("en-US");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(async () => (await sql<{ v: unknown }>("SELECT value AS v FROM platform_settings WHERE key = 'country_locales'"))[0]?.v).toEqual({ MX: "en-US" });
  await op.reload();
  await expect(op.locator("html")).toHaveAttribute("lang", "en-US");
  await sql("DELETE FROM platform_settings WHERE key = 'country_locales'");
  await op.reload();
  await expect(op.locator("html")).toHaveAttribute("lang", "es-MX");

  // The console stays in English.
  await page.goto("/console/businesses");
  await expect(page.getByRole("navigation").getByText("All businesses").first()).toBeVisible();

  // Signed out: the browser's language.
  for (const [locale, heading] of [["es-MX", "Iniciar sesión"], ["en-US", "Sign in"]] as const) {
    const c = await browser.newContext({ locale });
    const p = await c.newPage();
    await p.goto("/sign-in");
    await expect(p.getByRole("heading", { name: heading })).toBeVisible();
    await c.close();
  }
  await ctx.close();
});

test("a Spanish-first business can opt into English without publishing or changing another tenant",async({page})=>{
  await signIn(page,"owner@demo.test");
  await page.goto("/context/agent");
  await page.waitForLoadState("networkidle");
  const option=page.locator('input[name="englishOnRequest"]');
  await expect(option).not.toBeChecked();
  await option.check();
  await page.getByRole("button",{name:"Save draft"}).click();
  await expect.poll(async()=>sql("SELECT tenant_id FROM context_versions WHERE profile->>'englishOnRequest'='true' AND status='draft'")).toEqual([{tenant_id:"demo"}]);
  await page.reload();
  await expect(option).toBeChecked();
  expect(await sql("SELECT id FROM context_versions WHERE profile->>'englishOnRequest'='true' AND status='published'")).toHaveLength(0);
});
