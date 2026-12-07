// Context editor, gaps and admin (I9, I14, I15): publish a change, answer a gap, the admin
// overview with its audit log, and "not found" for everyone else.
import { expect, test } from "@playwright/test";
import { ADMIN, OWNER, plantCall, signIn, sql } from "./helpers";

test.describe.configure({ mode: "serial" });

test("an owner publishes new hours: the live version has them and the next call would use them", async ({ page }) => {
  await signIn(page, OWNER);
  await page.goto("/context/business");
  const hours = page.locator('textarea[name="publishedHours"]');
  await hours.fill("lunes a viernes, 08:00–18:00; sábados, 09:00–13:00");
  // The draft is shared by every tab, so the unsaved change shows on Review and publish.
  await page.getByTestId("knowledge-tabs").getByRole("link", { name: "Review and publish" }).click();
  await expect(page.getByTestId("diff")).toContainText("sábados, 09:00–13:00");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByTestId("versions")).toContainText("Draft");
  page.once("dialog", (d) => void d.accept());
  await page.getByTestId("publish").click();
  await expect(page.getByTestId("context-message")).toContainText("is live");

  const [live] = await sql<{ version: number; instructions: string }>(
    `SELECT version, instructions FROM context_versions WHERE tenant_id = 'fumifaster' AND status = 'published'`,
  );
  expect(live!.version).toBe(2);
  expect(live!.instructions).toContain("Horario: lunes a viernes, 08:00–18:00; sábados, 09:00–13:00.");
});

test("a gap shows in the panel; answering it and publishing marks it resolved by that version", async ({ page }) => {
  const callId = await plantCall("fumifaster", "e2e_gap", { caller: "••••8888", lines: [["caller", "¿Fumigan bodegas?"]] });
  await sql(`INSERT INTO unanswered_questions (tenant_id, call_id, transcript_seq, question) VALUES ('fumifaster', $1, 1, '¿Fumigan bodegas?')`, [callId]);

  await signIn(page, OWNER);
  await page.goto("/context/questions");
  const gap = page.getByTestId("gap").filter({ hasText: "¿Fumigan bodegas?" });
  await expect(gap).toContainText("1 call");
  await gap.getByTestId("gap-answer").click();
  await expect(page).toHaveURL(/\/context\/answers$/);
  await page.getByTestId("faq-answer").last().fill("Sí, también atendemos bodegas.");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByTestId("publish-state")).toContainText("Draft");
  page.once("dialog", (d) => void d.accept());
  await page.getByTestId("publish").click();
  await expect(page.getByTestId("context-message")).toContainText("is live");
  await page.getByTestId("knowledge-tabs").getByRole("link", { name: /Caller questions/ }).click();
  await expect(page.getByTestId("gaps-panel")).not.toContainText("¿Fumigan bodegas?");

  const [row] = await sql<{ status: string; version: number }>(
    `SELECT u.status, v.version FROM unanswered_questions u JOIN context_versions v ON v.id = u.resolved_by_version_id WHERE u.call_id = $1`,
    [callId],
  );
  expect(row).toEqual({ status: "resolved", version: 3 });
});

test("the admin sees every business with cost and score, and viewing one is audited", async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto("/calls");
  await expect(page).toHaveURL(/\/console\/businesses$/);
  const rows = page.getByTestId("admin-tenant-row");
  // Every business: the seeded two, plus any that earlier specs created (B14).
  const [{ n }] = await sql<{ n: number }>("SELECT count(*)::int AS n FROM tenants");
  await expect(rows).toHaveCount(n);
  await expect(rows.filter({ hasText: "Fumifaster" }).getByTestId("cost-today")).toContainText("$");
  await expect(rows.filter({ hasText: "Demo Plomería" })).toBeVisible();

  const before = (await sql(`SELECT 1 FROM admin_audit WHERE action = 'view_as'`)).length;
  await rows.filter({ hasText: "Fumifaster" }).getByRole("button", { name: "View as admin" }).click();
  await expect(page.getByTestId("view-as-banner")).toContainText("Fumifaster");
  const after = await sql<{ subject_tenant_id: string }>(`SELECT subject_tenant_id FROM admin_audit WHERE action = 'view_as' ORDER BY id`);
  expect(after.length).toBe(before + 1);
  expect(after.at(-1)!.subject_tenant_id).toBe("fumifaster");
});

test("an owner gets 'not found' on every admin page", async ({ page }) => {
  await signIn(page, OWNER);
  for (const path of ["/admin", "/admin/tenants", "/console", "/console/businesses", "/console/businesses/fumifaster", "/console/rates", "/console/health", "/console/new"]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(404);
    await expect(page.getByText("Not found.")).toBeVisible();
    await expect(page.getByTestId("admin-tenants")).toHaveCount(0);
  }
});
