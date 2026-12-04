// App shell (P2, P11): sidebar, Ctrl+K search, theme choice and the skip link.
import { expect, test } from "@playwright/test";
import { OWNER, plantCall, signIn } from "./helpers";

test.describe.configure({ mode: "serial" });

test("the sidebar groups an owner's pages", async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto("/calls");
  await expect(page.locator('nav[aria-label="Main"] a')).toHaveText(["Calls", "Follow-ups", "Knowledge", "Usage", "Team", "Business settings"]);
  await expect(page.locator('a[aria-current="page"]', { hasText: "Calls" })).toBeVisible();
});

test("Ctrl+K finds a call by its last four digits and opens it", async ({ page }) => {
  const callId = await plantCall("fumifaster", "e2e_search", { caller: "••••4242", topic: "Búsqueda rápida", lines: [["agent", "Hola."]] });
  await signIn(page, OWNER);
  await page.goto("/calls");
  // Wait until the page is interactive (the list has loaded) before using the shortcut.
  await expect(page.getByTestId("call-card").first()).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(page.getByTestId("command-menu")).toBeVisible();
  await page.keyboard.type("4242");
  await expect(page.getByRole("option", { name: /••••4242/ })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/calls/${callId}$`));
});

test("the theme choice applies at once and survives a reload", async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto("/calls");
  await expect(page.getByTestId("call-card").first()).toBeVisible();
  await page.getByTestId("user-menu").click();
  await page.getByRole("menuitem", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByTestId("call-card").first()).toBeVisible();
  await page.getByTestId("user-menu").click();
  await page.getByRole("menuitem", { name: "Light" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("the first Tab stop skips to the content", async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto("/calls");
  await expect(page.getByTestId("call-card").first()).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();
});

test("an owner adds a team member, changes their role and removes them", async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto("/settings/team");
  await expect(page.getByTestId("team-member").first()).toBeVisible();
  await page.getByTestId("invite").click();
  await page.getByLabel("Email").fill("e2e-new@fumifaster.test");
  await page.getByRole("dialog").getByText("Viewer", { exact: true }).click();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  const row = page.getByTestId("team-member").filter({ hasText: "e2e-new@fumifaster.test" });
  await expect(row).toContainText("Hasn't signed in yet");
  await row.locator("select").selectOption("manager");
  await expect(row.locator("select")).toHaveValue("manager");
  await row.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(row).toHaveCount(0);
  // The owner's own row is never editable.
  await expect(page.getByTestId("team-member").filter({ hasText: OWNER }).locator("select")).toHaveCount(0);
});
