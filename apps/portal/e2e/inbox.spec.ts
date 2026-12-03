// Inbox (I6, I7, I8): sign-in, business isolation, filters in the URL, live lines in two
// browsers, reload mid-call, and the phone layout.
import { expect, test } from "@playwright/test";
import { DEMO_OWNER, OWNER, addLine, plantCall, signIn } from "./helpers";

test.describe.configure({ mode: "serial" });

test("signed-out visitors are sent to sign-in", async ({ page }) => {
  await page.goto("/calls");
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("an owner sees only their business's calls, and filters survive a reload", async ({ page }) => {
  await plantCall("fumifaster", "e2e_f_ended", { caller: "••••1111", topic: "Termitas" });
  await plantCall("fumifaster", "e2e_f_abandoned", { status: "abandoned", caller: "••••2222" });
  await plantCall("demo", "e2e_d_ended", { caller: "••••9999", topic: "Fuga DEMO" });

  await signIn(page, OWNER);
  await page.goto("/calls");
  const list = page.getByTestId("call-list");
  await expect(list.getByText("••••1111")).toBeVisible();
  await expect(list.getByText("••••2222")).toBeVisible();
  await expect(list.getByText("••••9999")).toHaveCount(0);

  await page.getByTestId("filter-status").selectOption("ended");
  await expect(page).toHaveURL(/status=ended/);
  await expect(list.getByText("••••2222")).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("filter-status")).toHaveValue("ended");
  await expect(list.getByText("••••1111")).toBeVisible();
  await expect(list.getByText("••••2222")).toHaveCount(0);

  // Searching by the last digits (a number in the URL) works.
  await page.goto("/calls?q=1111");
  await expect(list.getByText("••••1111")).toBeVisible();
  await expect(list.getByTestId("call-card")).toHaveCount(1);
});

test("a viewer of another business is refused that business's call stream", async ({ page }) => {
  const demoCall = await plantCall("demo", "e2e_d_private", { lines: [["agent", "Hola demo"]] });
  await signIn(page, OWNER);
  const res = await page.request.get(`/api/calls/${demoCall}/stream`);
  expect(res.status()).toBe(404);
});

test("two browsers see a new line within about a second; a reload mid-call has no gaps or repeats", async ({ browser }) => {
  const callId = await plantCall("fumifaster", "e2e_live", {
    status: "live",
    caller: "••••3333",
    lines: [
      ["agent", "Hola, gracias por llamar."],
      ["caller", "¿Tienen servicio hoy?"],
    ],
  });
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  await signIn(a, OWNER);
  await signIn(b, OWNER);
  await Promise.all([a.goto(`/calls/${callId}`), b.goto(`/calls/${callId}`)]);
  for (const p of [a, b]) {
    await expect(p.getByTestId("transcript").locator("li")).toHaveCount(2);
    await expect(p.getByTestId("transcribed")).toHaveCount(1);
  }

  const started = Date.now();
  await addLine(callId, "fumifaster", 3, "agent", "Sí, hoy atendemos hasta las 20:00.");
  await Promise.all([
    expect(a.getByText("Sí, hoy atendemos hasta las 20:00.")).toBeVisible({ timeout: 2000 }),
    expect(b.getByText("Sí, hoy atendemos hasta las 20:00.")).toBeVisible({ timeout: 2000 }),
  ]);
  expect(Date.now() - started).toBeLessThan(2000);

  await a.reload();
  await addLine(callId, "fumifaster", 4, "caller", "Perfecto, gracias.");
  await expect(a.getByText("Perfecto, gracias.")).toBeVisible({ timeout: 3000 });
  const seqs = await a.getByTestId("transcript").locator("li[data-seq]").evaluateAll((els) => els.map((e) => Number(e.getAttribute("data-seq"))));
  expect(seqs).toEqual([1, 2, 3, 4]);
});

test("phone layout (375 px): list, then the call, then the details sheet", async ({ browser }) => {
  const callId = await plantCall("fumifaster", "e2e_phone", { caller: "••••4444", lines: [["agent", "Hola desde el teléfono."]] });
  const page = await (await browser.newContext({ viewport: { width: 375, height: 812 } })).newPage();
  await signIn(page, OWNER);
  await page.goto("/calls");
  await expect(page.getByTestId("call-list")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

  await page.goto(`/calls/${callId}`);
  await expect(page.getByText("Hola desde el teléfono.")).toBeVisible();
  await expect(page.getByTestId("call-list")).toBeHidden();
  await page.getByRole("button", { name: "Details" }).click();
  await expect(page.getByRole("dialog", { name: "Call details" })).toBeVisible();
  await expect(page.getByRole("dialog").getByText("••••4444")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
});

test("the Demo owner does not see Fumifaster calls", async ({ page }) => {
  await signIn(page, DEMO_OWNER);
  await page.goto("/calls");
  await expect(page.getByTestId("call-list").getByText("••••9999")).toBeVisible();
  await expect(page.getByTestId("call-list").getByText("••••1111")).toHaveCount(0);
});
