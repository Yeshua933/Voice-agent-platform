// Roles and permissions (P3, P7, P8–P10): what each role can open, and the role-specific limits.
import { expect, test, type Page } from "@playwright/test";
import { plantCall, signIn, sql } from "./helpers";

test.describe.configure({ mode: "serial" });

const PATHS = ["/calls", "/follow-ups", "/context", "/settings/team", "/settings/business", "/console/businesses", "/console/features", "/console/roles", "/console/team", "/console/audit", "/console/jobs", "/console/config", "/console/rates"];

/** "404", or the path the browser ended up on (some pages redirect). */
async function outcome(page: Page, path: string) {
  const res = await page.goto(path);
  return res?.status() === 404 ? "404" : new URL(page.url()).pathname;
}

const ALL_BUSINESS = ["/calls", "/follow-ups", "/context", "/settings/team", "/settings/business"];
const NO_CONSOLE = Array(8).fill("404");
const CONSOLE = (allowed: string[]) => PATHS.slice(5).map((p) => (allowed.includes(p) ? p : "404"));
// Platform staff with no business chosen are sent to the console from business pages.
const STAFF_BUSINESS = Array(5).fill("/console/businesses");

const MATRIX: Record<string, string[]> = {
  "owner@fumifaster.test": [...ALL_BUSINESS, ...NO_CONSOLE],
  "admin@fumifaster.test": [...ALL_BUSINESS, ...NO_CONSOLE],
  "manager@fumifaster.test": ["/calls", "/follow-ups", "/context", "404", "404", ...NO_CONSOLE],
  "viewer@fumifaster.test": ["/calls", "/follow-ups", "/context", "404", "404", ...NO_CONSOLE],
  "staff@fumifaster.test": ["/follow-ups", "/follow-ups", "404", "404", "404", ...NO_CONSOLE],
  "admin@platform.test": [...STAFF_BUSINESS, ...CONSOLE(PATHS.slice(5))],
  "developer@platform.test": [...STAFF_BUSINESS, ...CONSOLE(["/console/businesses", "/console/features", "/console/audit", "/console/jobs", "/console/config"])],
  "support@platform.test": [...STAFF_BUSINESS, ...CONSOLE(["/console/businesses", "/console/audit"])],
  "billing@platform.test": [...STAFF_BUSINESS, ...CONSOLE(["/console/businesses", "/console/rates"])],
};

for (const [email, expected] of Object.entries(MATRIX)) {
  test(`page access for ${email}`, async ({ page }) => {
    await signIn(page, email);
    const seen: string[] = [];
    for (const path of PATHS) seen.push(await outcome(page, path));
    expect(Object.fromEntries(PATHS.map((p, i) => [p, seen[i]]))).toEqual(Object.fromEntries(PATHS.map((p, i) => [p, expected[i]])));
  });
}

test("staff see only follow-ups assigned to them, and cannot open other calls", async ({ page }) => {
  const mine = await plantCall("fumifaster", "e2e_staff_mine", { caller: "••••8101", topic: "Para staff", lines: [["agent", "Hola."]] });
  const other = await plantCall("fumifaster", "e2e_staff_other", { caller: "••••8102", topic: "De otro", lines: [["agent", "Hola."]] });
  await sql(`UPDATE calls SET follow_up = 'to_call_back', assigned_to = 'staff@fumifaster.test' WHERE id = $1`, [mine]);
  await sql(`UPDATE calls SET follow_up = 'to_call_back', assigned_to = NULL WHERE id = $1`, [other]);

  await signIn(page, "staff@fumifaster.test");
  await page.goto("/follow-ups");
  await expect(page.getByTestId("follow-up-card").filter({ hasText: "••••8101" })).toBeVisible();
  await expect(page.getByTestId("follow-up-card").filter({ hasText: "••••8102" })).toHaveCount(0);
  await expect(page.getByTestId("filter-assigned")).toHaveCount(0);
  expect((await page.request.get(`/api/calls/${other}/stream`)).status()).toBe(404);

  await page.goto(`/calls/${mine}`);
  await expect(page.getByText("Hola.")).toBeVisible();
});

test("viewer reads but changes nothing; manager saves drafts but cannot publish", async ({ browser }) => {
  const viewer = await (await browser.newContext()).newPage();
  await signIn(viewer, "viewer@fumifaster.test");
  await viewer.goto("/context");
  await expect(viewer.getByText("Your role can read the knowledge but not change it.")).toBeVisible();
  await expect(viewer.getByRole("button", { name: "Save draft" })).toHaveCount(0);

  const manager = await (await browser.newContext()).newPage();
  await signIn(manager, "manager@fumifaster.test");
  await manager.goto("/context");
  await expect(manager.getByRole("button", { name: "Save draft" })).toBeVisible();
  await expect(manager.getByTestId("publish")).toHaveCount(0);
});

test("platform staff viewing a business are read-only, and every view is audited", async ({ page }) => {
  await signIn(page, "support@platform.test");
  await page.goto("/console/businesses");
  await page.getByTestId("admin-tenant-row").filter({ hasText: "Fumifaster" }).getByRole("button", { name: "View as admin" }).click();
  await expect(page.getByTestId("view-as-banner")).toBeVisible();
  await page.goto("/context");
  await expect(page.getByTestId("context-form")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save draft" })).toHaveCount(0);
  await expect(page.getByTestId("cost-total")).toHaveCount(0);
  const rows = await sql<{ n: number }>(`SELECT count(*)::int AS n FROM admin_audit WHERE admin_email = 'support@platform.test' AND action = 'view_as'`);
  expect(rows[0]!.n).toBeGreaterThan(0);
});
