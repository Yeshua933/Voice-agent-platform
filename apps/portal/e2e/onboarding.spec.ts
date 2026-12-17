// Onboarding in the browser (billing plan B14): a staff-created business through the checklist,
// the wizard (with resume), a replayed test call and go-live; and self-serve sign-up with its
// limits. Uses its own businesses; the seeded ones are never changed.
import { expect, test, type Page } from "@playwright/test";
import { startFakeStripe, type FakeStripe } from "@vap/fake-stripe";
import { FAKE_STRIPE_PORT } from "../playwright.config";
import { ADMIN, addTestPlan, createBusiness, signIn, signInByLink, sql } from "./helpers";

let fake: FakeStripe;
test.beforeAll(async () => {
  fake = await startFakeStripe({ port: FAKE_STRIPE_PORT, webhookUrl: "http://127.0.0.1:3310/api/billing/webhook", webhookSecret: "whsec_fake_development_only" });
  // Self-serve sign-ups start on the first public plan with a trial that can be bought.
  await addTestPlan("e2e_start", 299, 14, 1);
});
test.afterAll(async () => fake.close());

const stage = async (id: string) => (await sql<{ stage: string }>("SELECT stage FROM onboarding WHERE subject_tenant_id = $1", [id]))[0]?.stage;

test.describe.serial("onboarding", () => {
  test("a failed organization insert rolls back the whole business and number", async ({ page }) => {
    await signIn(page, ADMIN);
    await sql(`INSERT INTO "organization" (id, name, slug, "createdAt") VALUES ('collision', 'Collision', 'collision', now())`);
    try {
      await page.goto("/console/new");
      await page.waitForLoadState("networkidle");
      await expect(page.locator("select[name=planKey] option[value=basico]")).toHaveCount(0);
      for (const [name, value] of Object.entries({ id: "collision", name: "Collision", phone: "+529981110701", ownerEmail: "owner@collision.test" })) {
        await page.locator(`input[name=${name}]`).fill(value);
      }
      await page.getByRole("button", { name: "Create business" }).click();
      await expect(page.locator('[data-testid="new-business"] [role="status"]')).toBeVisible();
      expect(await sql("SELECT 1 FROM tenants WHERE id = 'collision'")).toEqual([]);
      expect(await sql("SELECT 1 FROM phone_numbers WHERE e164 = '+529981110701'")).toEqual([]);
    } finally {
      await sql(`DELETE FROM "organization" WHERE id = 'collision'`);
    }
  });

  test("staff create a business; the owner follows the checklist and the wizard; a test call; go live", async ({ page, browser }) => {
    test.setTimeout(180_000);
    await signIn(page, ADMIN);
    await createBusiness(page, { id: "arranque", name: "Arranque Plomería", phone: "+529981110700", owner: "Duena@Arranque.test" });
    expect(await stage("arranque")).toBe("setup");
    await page.goto("/console/onboarding");
    await expect(page.locator("[data-tenant=arranque]")).toContainText("Setting up");

    // The welcome email went to the owner, in Spanish (a Mexican business).
    const [welcome] = await sql<{ locale: string }>("SELECT locale FROM email_outbox WHERE template = 'welcome' AND to_email = 'duena@arranque.test'");
    expect(welcome?.locale).toBe("es-MX");

    const ctx = await browser.newContext();
    const op = await ctx.newPage();
    await signInByLink(op, "duena@arranque.test");
    const card = op.getByTestId("getting-started");
    await expect(card).toContainText("Primeros pasos");
    await expect(op.getByTestId("go-live").getByRole("button", { name: "Empezar a atender" })).toBeDisabled();

    await sql(`UPDATE context_versions SET profile = profile || '{"industry":"pest_control"}'::jsonb,
      resolves_gaps = '["00000000-0000-4000-8000-000000000001"]'::jsonb WHERE tenant_id = 'arranque' AND status = 'draft'`);
    // The wizard: resumes where it stopped, publishes without the Knowledge page.
    await card.locator("[data-step=knowledge]").getByRole("link", { name: "Continuar configuración" }).click();
    await op.waitForURL(/\/setup/);
    await op.getByTestId("wizard-next").click();
    await expect(op.getByTestId("wizard-next")).toBeDisabled();
    expect(await sql("SELECT profile->>'industry' AS industry, jsonb_array_length(resolves_gaps) AS gaps FROM context_versions WHERE tenant_id = 'arranque' AND status = 'draft'")).toEqual([{ industry: "pest_control", gaps: 1 }]);
    await op.locator("#w-services").fill("Plomería residencial");
    await op.locator("#w-hours").fill("Lunes a viernes, 9:00 a 18:00 (pendiente de confirmar)");
    await expect(op.getByTestId("wizard-next")).toBeDisabled();
    await expect(op.getByText(/Confirma el horario y los servicios/)).toBeVisible();
    await op.locator("#w-hours").fill("Lunes a viernes, 9:00 a 18:00");
    await op.getByTestId("wizard-next").click();
    await expect(op.getByTestId("wizard-step-2")).toBeVisible();
    await op.goto("/calls");
    await op.goto("/setup");
    await expect(op.getByTestId("wizard-step-2")).toBeVisible();
    await op.getByRole("button", { name: "Agregar una pregunta" }).click();
    await op.getByLabel("Pregunta", { exact: true }).fill("¿Atienden los domingos?");
    await expect(op.getByTestId("wizard-next")).toBeDisabled();
    await op.getByLabel("Respuesta", { exact: true }).fill("No.");
    await op.getByTestId("wizard-next").click();
    await op.locator("#w-disclosure").fill("Esta llamada se transcribe; consulte nuestro aviso de privacidad.");
    await expect(op.getByTestId("greeting-preview")).toContainText("Hola, gracias por llamar a Arranque Plomería.");
    await op.getByTestId("wizard-next").click();
    await expect(op.getByTestId("wizard-step-4")).toContainText("Tu plan está listo");
    await op.getByTestId("wizard-next").click();
    await op.getByTestId("wizard-publish").click();
    await expect(op.getByRole("status").filter({ hasText: "Publicado" })).toBeVisible();

    // Working alone; going live is still refused without a test call.
    await op.goto("/calls");
    await op.waitForLoadState("networkidle");
    await card.getByRole("switch").click();
    await expect(card.locator("[data-step=team]")).toHaveAttribute("data-done", "true");
    await expect(card.locator("[data-step=test_call]")).toHaveAttribute("data-done", "false");
    await expect(op.getByTestId("go-live").getByRole("button", { name: "Empezar a atender" })).toBeDisabled();

    await card.locator("#test-caller").fill("+15555550199");
    await card.getByRole("button", { name: "Permitir llamadas de prueba" }).click();
    await expect(card.getByRole("status").filter({ hasText: "Pruebas habilitadas" })).toBeVisible();

    // A replayed call to the assigned number (fake OpenAI, a real agent process) is the test call.
    await page.goto("/console/replay");
    await page.waitForLoadState("networkidle");
    await page.locator("#replay-business").selectOption("arranque");
    await page.getByTestId("run-replay").click();
    await expect(page.getByTestId("replay-result")).toBeVisible({ timeout: 90_000 });
    await op.reload();
    await expect(card.locator("[data-step=test_call]")).toHaveAttribute("data-done", "true");
    await op.getByTestId("go-live").getByRole("button", { name: "Empezar a atender" }).click();
    await expect(op.getByTestId("getting-started")).toHaveCount(0);
    expect(await stage("arranque")).toBe("live");
    await ctx.close();
  });

  test("the outbox shows every email and never a sign-in link", async ({ page }) => {
    await signIn(page, ADMIN);
    await page.goto("/console/outbox");
    await page.waitForLoadState("networkidle");
    await expect(page.getByTestId("outbox-list")).toContainText("duena@arranque.test");
    await page.locator("[data-template=sign_in_link]").first().click();
    const frame = page.frameLocator("[data-testid=outbox-email] iframe");
    await expect(frame.locator("a")).toHaveAttribute("href", "#");
    expect(await frame.locator("html").innerHTML()).not.toMatch(/token|magic-link/);
    const owner = await page.context().browser()!.newContext();
    const op = await owner.newPage();
    await signIn(op, "owner@fumifaster.test");
    expect((await op.goto("/console/outbox"))?.status()).toBe(404);
    await owner.close();
  });

  test("self-serve sign-up: invite code, one-use link, wizard and trial; repeats and floods are refused", async ({ browser, page }) => {
    test.setTimeout(180_000);
    const ctx = await browser.newContext({ locale: "es-MX" });
    const sp = await ctx.newPage();
    const submit = async (p: Page, f: { business: string; email: string; phone: string; code?: string }) => {
      await p.goto(`/sign-up${f.code ? `?code=${f.code}` : ""}`);
      await p.waitForLoadState("networkidle");
      await p.locator("#su-businessName").fill(f.business);
      await p.locator("#su-email").fill(f.email);
      await p.locator("#su-phone").fill(f.phone);
      if (!f.code) await p.locator("#su-inviteCode").fill("WRONG-CODE");
      await p.getByRole("button", { name: "Crear mi cuenta" }).click();
    };

    // Closed by default.
    await submit(sp, { business: "Taller Ruiz", email: "ruiz@taller.test", phone: "+529981230000" });
    await expect(sp.getByTestId("signup-error")).toContainText("necesita un código de invitación");
    await signIn(page, ADMIN);
    await page.goto("/console/onboarding");
    await page.waitForLoadState("networkidle");
    await page.getByLabel(/Invite codes/).fill("SOCIO-2026");
    await page.getByTestId("signup-settings").getByRole("button", { name: "Save" }).click();
    await expect.poll(async () => (await sql<{ v: { inviteCodes: string[] } }>("SELECT value AS v FROM platform_settings WHERE key = 'signup'"))[0]?.v.inviteCodes).toEqual(["SOCIO-2026"]);

    // A placeholder trial must not let a user create a business they cannot activate.
    const offered = await sql<{ key: string }>("UPDATE plans SET public = false WHERE public AND NOT placeholder RETURNING key");
    try {
      await sp.goto("/sign-up?code=SOCIO-2026");
      await expect(sp.getByText(/Las pruebas gratis no están disponibles/)).toBeVisible();
      await expect(sp.getByTestId("signup-form")).toHaveCount(0);
    } finally {
      await sql("UPDATE plans SET public = true WHERE key = ANY($1)", [offered.map((p) => p.key)]);
    }

    // Nothing is created until the emailed link is opened; it works once.
    await submit(sp, { business: "Taller Ruiz", email: "ruiz@taller.test", phone: "+529981230000", code: "SOCIO-2026" });
    await expect(sp.getByTestId("signup-sent")).toContainText("ruiz@taller.test");
    expect((await sql<{ n: number }>(`SELECT count(*)::int AS n FROM "user" WHERE email = 'ruiz@taller.test'`))[0]!.n).toBe(0);
    const [mail] = await sql<{ text: string }>("SELECT text FROM email_outbox WHERE template = 'signup_verify' AND to_email = 'ruiz@taller.test'");
    const link = mail!.text.match(/https?:\/\/\S+/)![0];
    await sp.goto(link);
    await sp.waitForURL(/\/setup/, { timeout: 30_000 });
    const second = await browser.newContext({ locale: "es-MX" });
    const sp2 = await second.newPage();
    await sp2.goto(link);
    await expect(sp2.getByTestId("signup-verify")).toContainText("no es válido o ya venció");
    await second.close();

    // The plan step starts a card-free trial on the fake Stripe.
    const [t] = await sql<{ id: string }>("SELECT id FROM tenants WHERE name = 'Taller Ruiz'");
    expect((await sql<{ plan_key: string; status: string }>("SELECT plan_key, status::text FROM subscriptions WHERE tenant_id = $1", [t!.id]))[0]).toEqual({ plan_key: "e2e_start", status: "onboarding" });
    await sp.goto("/settings/billing");
    await sp.waitForLoadState("networkidle");
    await sp.locator("[data-testid=billing-plan][data-key=e2e_start]").getByRole("button", { name: "Elegir" }).click();
    await expect(sp.getByTestId("quote-today")).toHaveText("MXN 0.00");
    await sp.getByTestId("quote-confirm").click();
    await sp.waitForURL(/_fake\/checkout/);
    await sp.getByRole("button", { name: "Start free trial (no card)" }).click();
    await expect.poll(async () => (await sql<{ status: string }>("SELECT status::text FROM subscriptions WHERE tenant_id = $1", [t!.id]))[0]!.status).toBe("trial");

    // Repeats: the same email, the same company domain, the same phone.
    const other = await browser.newContext({ locale: "es-MX" });
    const op = await other.newPage();
    await submit(op, { business: "Taller Ruiz 2", email: "ruiz@taller.test", phone: "+529981239999", code: "SOCIO-2026" });
    await expect(op.getByTestId("signup-error")).toContainText("ya tiene una cuenta");
    await submit(op, { business: "Taller Ruiz 3", email: "otra@taller.test", phone: "+529981238888", code: "SOCIO-2026" });
    await expect(op.getByTestId("signup-error")).toContainText("Ya hay una prueba gratis");
    await submit(op, { business: "Otro taller", email: "alguien@otro.test", phone: "+529981230000", code: "SOCIO-2026" });
    await expect(op.getByTestId("signup-error")).toContainText("Ya hay una prueba gratis");
    // Floods: 5 requests per IP address per hour (one used above).
    for (let i = 1; i <= 4; i++) {
      await submit(op, { business: `Negocio ${i}`, email: `dueno${i}@empresa${i}.test`, phone: `+52998123100${i}`, code: "SOCIO-2026" });
      await expect(op.getByTestId("signup-sent")).toBeVisible();
    }
    await submit(op, { business: "Negocio 6", email: "dueno6@empresa6.test", phone: "+529981231006", code: "SOCIO-2026" });
    await expect(op.getByTestId("signup-error")).toContainText("Demasiados intentos");
    await Promise.all([other.close(), ctx.close()]);
  });
});
