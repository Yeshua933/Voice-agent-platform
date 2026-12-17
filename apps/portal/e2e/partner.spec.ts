import { expect, test, type Page } from "@playwright/test";
import { ADMIN, signIn, sql, plantCall } from "./helpers";

const partner = "support@platform.test";
test.beforeEach(async () => {
  await sql("UPDATE platform_staff SET role='partner' WHERE email=$1", [partner]);
});
test.afterEach(async () => {
  await sql("UPDATE platform_staff SET role='support' WHERE email=$1", [partner]);
});

async function selectBusiness(page: Page) {
  await signIn(page, partner);
  await page.goto("/console/businesses");
  await page.getByTestId("view-as-fumifaster").click();
  await expect(page.getByTestId("view-as-banner")).toContainText("Business Partner");
}
async function review(page: Page, label: string, approve = true) {
  await page.goto("/console/approvals");
  const card = page.locator("details").filter({ hasText: label }).filter({ hasText: "pending" }).first();
  await card.locator("summary").click();
  page.once("dialog", (d) => void d.accept());
  await card.getByRole("button", { name: approve ? "Approve and apply" : "Reject" }).click();
}

test("partner pilot needs approval, never grants itself review access", async ({ page, browser }) => {
  await signIn(page, partner);
  await page.goto("/console/new");
  await page.waitForLoadState("networkidle");
  for (const [key, value] of Object.entries({ id: "partner-test", name: "Partner Test", phone: "+529981110722", ownerEmail: "customer@partner.test" })) {
    await page.locator(`input[name=${key}]`).fill(value);
  }
  await page.getByRole("button", { name: "Submit for approval" }).click();
  await expect(page.getByRole("status")).toContainText("Submitted");
  expect(await sql("SELECT id FROM tenants WHERE id='partner-test'")).toHaveLength(0);
  await page.goto("/console/approvals");
  await expect(page.locator("summary").filter({ hasText: "partner-test" })).toContainText("pending");
  await expect(page.getByText("Approve and apply")).toHaveCount(0);
  await page.goto("/console/team");
  await expect(page.getByTestId("platform-team")).toHaveCount(0);
  const owner = await browser.newPage();
  await signIn(owner, ADMIN);
  await review(owner, "partner-test");
  await expect(owner.getByRole("status")).toContainText("Approved and applied");
  expect(await sql("SELECT stage FROM onboarding WHERE subject_tenant_id='partner-test'")).toEqual([{ stage: "setup" }]);
  await owner.close();
});

test("partner edits are isolated, replaced requests cannot publish, owner can apply and audit", async ({ page, browser }) => {
  test.setTimeout(90000);
  await selectBusiness(page);
  await page.goto("/context/business");
  const hours = page.locator('textarea[name="publishedHours"]');
  const original = await hours.inputValue();
  const propose = async (text: string) => {
    await hours.fill(text);
    await page.getByRole("button", { name: "Submit for approval" }).click();
    await expect(page.getByTestId("publish-state")).toContainText("Pending owner review");
  };
  await propose("First proposal");
  await expect(page.getByTestId("publish")).toHaveCount(0);
  const owner = await browser.newPage();
  await signIn(owner, ADMIN);
  await owner.goto("/console/approvals");
  await owner.locator("summary").filter({ hasText: "Publish knowledge" }).first().click();
  await propose("Updated hours");
  expect(await sql("SELECT profile->>'publishedHours' AS hours FROM context_versions WHERE tenant_id='fumifaster' AND status='published'")).toEqual([
    { hours: original },
  ]);
  owner.once("dialog", (d) => void d.accept());
  await owner.getByRole("button", { name: "Approve and apply" }).first().click();
  await expect(owner.getByRole("status")).toContainText(/replaced|handled/);
  await review(owner, "Publish knowledge");
  await expect(owner.getByRole("status")).toContainText("Approved and applied");
  expect(await sql("SELECT profile->>'publishedHours' AS hours FROM context_versions WHERE tenant_id='fumifaster' AND status='published'")).toEqual([
    { hours: "Updated hours" },
  ]);
  expect(await sql("SELECT id FROM admin_audit WHERE action LIKE 'approved_publish:%' AND before_value IS NOT NULL AND after_value IS NOT NULL")).toHaveLength(
    1,
  );
  await owner.close();
});

test("activation checks cannot be skipped, revoked partner requests can only be rejected", async ({ page }) => {
  await signIn(page, ADMIN);
  await sql(
    "INSERT INTO onboarding(subject_tenant_id,stage,created_by) VALUES ('demo','setup','test') ON CONFLICT(subject_tenant_id) DO UPDATE SET stage='setup'",
  );
  await sql(
    `INSERT INTO partner_requests(business,requester,kind,baseline,proposal)
 SELECT 'demo',$1,'activate',jsonb_build_object('stage','setup','working_alone',working_alone,
 'numbers',(SELECT coalesce(jsonb_agg(jsonb_build_object('e164',e164) ORDER BY e164),'[]') FROM phone_numbers WHERE tenant_id='demo' AND active),
 'version',(SELECT id FROM context_versions WHERE tenant_id='demo' AND status='published')),'{"kind":"activate"}'
 FROM onboarding WHERE subject_tenant_id='demo'`,
    [partner],
  );
  await review(page, "Go live");
  await expect(page.getByRole("status")).toContainText("Incomplete checklist");
  await sql("UPDATE platform_staff SET role='support' WHERE email=$1", [partner]);
  await review(page, "Go live");
  await expect(page.getByRole("status")).toContainText("no longer");
  await review(page, "Go live", false);
  await expect(page.getByRole("status")).toContainText("Rejected");
  expect(await sql("SELECT stage FROM onboarding WHERE subject_tenant_id='demo'")).toEqual([{ stage: "setup" }]);
});

test("partner callback actions record the previous and new status", async ({ page }) => {
  const id = await plantCall("fumifaster", "partner-followup", { lines: [["caller", "Solicitud de prueba"]] });
  await selectBusiness(page);
  await page.goto("/calls/" + id);
  await page.getByTestId("send-to-follow-ups").first().click();
  await expect
    .poll(
      async () =>
        await sql(
          "SELECT before_value->>'status' AS prior, after_value->>'status' AS result FROM admin_audit WHERE call_id=$1 AND action='partner_follow_up'",
          [id],
        ),
    )
    .toEqual([{ prior: "none", result: "to_call_back" }]);
});

test("partner sets the public Mexican line without changing routing or a shared draft", async ({ page }) => {
  await signIn(page, partner);
  await page.goto("/console/businesses");
  await page.getByTestId("setup-fumifaster").click();
  const numbers = () => sql("SELECT e164,active FROM phone_numbers WHERE tenant_id='fumifaster' ORDER BY e164");
  const initial = await numbers();
  const versions = () => sql("SELECT id,profile FROM context_versions WHERE tenant_id='fumifaster' ORDER BY version");
  const before = await versions();
  await page.locator("#w-phone").fill("+529981110799");
  const next = page.getByTestId("wizard-next");
  await next.click();
  await page.locator("#w-hours").fill("Mon to Fri 9–5");
  await page.locator("#w-services").fill("Pest control");
  await next.click();
  await next.click();
  await page.locator("#w-disclosure").fill("Esta llamada se transcribe.");
  await next.click();
  await next.click();
  await page.getByTestId("wizard-publish").click();
  await expect(page.getByTestId("wizard").getByRole("status")).toContainText("Sent for review");
  expect(await numbers()).toEqual(initial);
  expect(await versions()).toEqual(before);
  expect(await sql("SELECT proposal->'profile'->>'publicPhone' AS phone FROM partner_requests WHERE business='fumifaster' AND status='pending'")).toEqual([
    { phone: "+529981110799" },
  ]);
});

test("partner requests activation, only the platform owner moves a ready pilot live", async ({ page, browser }) => {
  await sql(
    "INSERT INTO onboarding(subject_tenant_id,stage,created_by,working_alone) VALUES ('demo','setup','test',true) ON CONFLICT(subject_tenant_id) DO UPDATE SET stage='setup',working_alone=true",
  );
  await sql(
    `UPDATE context_versions SET profile=profile || '{"greetingDisclosure":"Esta llamada se transcribe."}'::jsonb WHERE tenant_id='demo' AND status='published'`,
  );
  await plantCall("demo", "partner-activation");
  await signIn(page, partner);
  await page.goto("/console/onboarding");
  await page.locator("[data-tenant=demo]").getByRole("button", { name: "Request activation" }).click({ timeout: 9000 });
  await expect.poll(async () => await sql("SELECT status FROM partner_requests WHERE kind='activate' AND status='pending'")).toEqual([{ status: "pending" }]);
  expect(await sql("SELECT stage FROM onboarding WHERE subject_tenant_id='demo'")).toEqual([{ stage: "setup" }]);
  const owner = await browser.newPage();
  await signIn(owner, ADMIN);
  await review(owner, "Go live");
  await expect(owner.getByRole("status")).toContainText("Approved and applied");
  expect(await sql("SELECT stage FROM onboarding WHERE subject_tenant_id='demo'")).toEqual([{ stage: "live" }]);
  await owner.close();
});
