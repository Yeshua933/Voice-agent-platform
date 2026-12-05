// Billing in the browser (billing plan B14): the owner's Billing page, staff corrections and the
// console Billing and Margin pages, against a fake Stripe. Uses its own business, "pagos", so the
// seeded businesses other tests read are never changed.
import { expect, test } from "@playwright/test";
import { startFakeStripe, type FakeStripe } from "@vap/fake-stripe";
import { FAKE_STRIPE_PORT } from "../playwright.config";
import { ADMIN, addTestPlan, createBusiness, signIn, signInByLink, sql } from "./helpers";

const OWNER = "duena@pagos.test";
let fake: FakeStripe;

test.beforeAll(async () => {
  fake = await startFakeStripe({ port: FAKE_STRIPE_PORT, webhookUrl: "http://127.0.0.1:3310/api/billing/webhook", webhookSecret: "whsec_fake_development_only" });
  await addTestPlan("e2e_small", 299, 7, 96);
  await addTestPlan("e2e_big", 999, 0, 97);
});
test.afterAll(async () => fake.close());

const sub = async () =>
  (await sql<{ plan_key: string; status: string; provider_subscription_id: string; cancel_at_period_end: boolean; extra_minutes_limit: number }>(
    "SELECT plan_key, status::text, provider_subscription_id, cancel_at_period_end, extra_minutes_limit FROM subscriptions WHERE tenant_id = 'pagos'",
  ))[0]!;

test.describe.serial("billing", () => {
  test("the owner starts a trial, confirms it, upgrades seeing the exact amount, limits extras and cancels", async ({ page, browser }) => {
    test.setTimeout(150_000);
    await signIn(page, ADMIN);
    await createBusiness(page, { id: "pagos", name: "Pagos Prueba", phone: "+12125550500", owner: OWNER, timezone: "America/New_York" });

    const ctx = await browser.newContext();
    const op = await ctx.newPage();
    await signInByLink(op, OWNER, "/settings/billing");
    await op.goto("/settings/billing");
    await op.waitForLoadState("networkidle");
    await expect(op.getByTestId("billing-summary")).toContainText("Pilot (no charge)");
    await expect(op.locator("[data-testid=billing-plan][data-key=basico]")).toContainText("Not available yet");

    // A free trial: nothing today, no card.
    await op.locator("[data-testid=billing-plan][data-key=e2e_small]").getByRole("button", { name: "Choose" }).click();
    await expect(op.getByTestId("quote-today")).toHaveText("MXN 0.00");
    await op.getByTestId("quote-confirm").click();
    await op.waitForURL(/_fake\/checkout/);
    await op.getByRole("button", { name: "Start free trial (no card)" }).click();
    await expect.poll(async () => (await sub()).status).toBe("trial");
    await op.goto("/settings/billing");
    await expect(op.getByTestId("billing-banner")).toContainText("Your free trial ends on");
    await expect(op.getByTestId("trial-unconfirmed")).toBeVisible();
    await expect(op.getByTestId("extra-limit")).toContainText("A trial never charges extra minutes");

    // Confirming the plan during the trial takes the card; nothing is charged before the trial ends.
    await op.locator("[data-testid=billing-plan][data-key=e2e_small]").getByRole("button", { name: "Confirm this plan" }).click();
    await expect(op.getByTestId("quote-today")).toHaveText("MXN 0.00");
    await op.getByTestId("quote-confirm").click();
    await op.waitForURL(/_fake\/checkout/);
    const invoices = fake.invoices.length;
    await op.getByRole("button", { name: "Pay with test card" }).click();
    await expect.poll(async () => fake.subscriptions.get((await sub()).provider_subscription_id)?.metadata).toMatchObject({ confirmed: "yes" });
    expect(fake.invoices.length).toBe(invoices);
    await fetch(`${fake.url}/_fake/subscriptions/${(await sub()).provider_subscription_id}/end_trial`, { method: "POST" });
    await expect.poll(async () => (await sub()).status).toBe("active");

    // Upgrade: the exact amount is shown and charged.
    await op.goto("/settings/billing");
    await op.waitForLoadState("networkidle");
    await op.locator("[data-testid=billing-plan][data-key=e2e_big]").getByRole("button", { name: "Choose" }).click();
    const today = await op.getByTestId("quote-today").innerText();
    await expect(op.getByTestId("quote-confirm")).toHaveText(`Confirm and pay ${today}`);
    await op.getByTestId("quote-confirm").click();
    await expect.poll(async () => (await sub()).plan_key).toBe("e2e_big");
    expect(`MXN ${(Number(fake.invoices.at(-1)!.total) / 100).toFixed(2)}`).toBe(today);

    // The extra-minutes limit, with the worst case shown.
    await op.reload();
    await op.getByLabel("Extra minutes a month").fill("10");
    await expect(op.getByTestId("extra-worst")).toHaveText("At most MXN 40.00 a month in extra minutes.");
    await op.getByRole("button", { name: "Save limit" }).click();
    await expect.poll(async () => (await sub()).extra_minutes_limit).toBe(10);

    // Cancel at the end of the month, then keep the plan.
    await op.getByRole("button", { name: "Cancel at end of month" }).click();
    await op.getByRole("button", { name: "Yes, cancel at end of month" }).click();
    await expect.poll(async () => (await sub()).cancel_at_period_end).toBe(true);
    await op.reload();
    await op.getByTestId("billing-cancel").getByRole("button", { name: "Keep my plan" }).click();
    await expect.poll(async () => (await sub()).cancel_at_period_end).toBe(false);
    await ctx.close();
  });

  test("a business admin cannot open Billing", async ({ page }) => {
    await signIn(page, "admin@fumifaster.test");
    const res = await page.goto("/settings/billing");
    expect(res?.status()).toBe(404);
  });

  test("staff hold, release and correct in the console; the dashboard and margin show the business", async ({ page }) => {
    test.setTimeout(90_000);
    await sql(`INSERT INTO usage_holds (subject_tenant_id, day, minutes, usual_minutes) VALUES ('pagos', current_date, 70, 1)`);
    await signIn(page, ADMIN);
    await page.goto("/console/businesses/pagos");
    await page.waitForLoadState("networkidle");
    await page.getByRole("tab", { name: "Billing" }).click();
    await page.getByRole("button", { name: "Release (charge)" }).click();
    await page.getByRole("dialog").getByLabel("Reason (the business may see it)").fill("Real calls during a promotion");
    await page.getByRole("dialog").getByRole("button", { name: "Release (charge)" }).click();
    await expect(page.getByTestId("usage-holds")).toContainText("Released");

    const adjust = page.getByTestId("billing-adjust");
    await adjust.getByLabel("Amount (MXN)").fill("100");
    await adjust.getByLabel("Reason (the business may see it)").fill("Sorry for the outage");
    await adjust.getByRole("button", { name: "Apply" }).click();
    await expect(page.getByTestId("adjustments")).toContainText("Credit MXN 100.00");
    const audit = await sql<{ action: string }>("SELECT action FROM admin_audit WHERE subject_tenant_id = 'pagos' AND (action LIKE 'billing_%' OR action LIKE 'usage_hold%')");
    expect(audit.length).toBeGreaterThanOrEqual(2);

    await page.goto("/console/billing");
    await expect(page.getByTestId("mrr")).not.toHaveText("MXN 0.00");
    await page.goto("/console/margin");
    await expect(page.locator("[data-testid=margin-row][data-tenant=pagos]").first()).toBeVisible();
  });
});
