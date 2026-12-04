// Cost, score and follow-ups (I10, I12, I13): live cost for the admin only, the score with
// evidence and rating, and the follow-up board across two browsers.
import { expect, test, type Page } from "@playwright/test";
import { ADMIN, OWNER, addLine, notifyCall, plantCall, signIn, sql } from "./helpers";

test.describe.configure({ mode: "serial" });

async function viewAsAdmin(page: Page, businessName: string) {
  await signIn(page, ADMIN);
  await page.goto("/console/businesses");
  await page.getByTestId("admin-tenant-row").filter({ hasText: businessName }).getByRole("button", { name: "View as admin" }).click();
  await expect(page.getByTestId("view-as-banner")).toBeVisible();
}

async function addCost(callId: string, seq: number, usd: string) {
  await sql(`INSERT INTO cost_lines (call_id, tenant_id, seq, part, provider, quantities, cost_usd, basis) VALUES ($1, 'fumifaster', $2, 'turn', 'openai', '{}', $3, 'measured')`, [callId, seq, usd]);
  await sql(`UPDATE calls SET cost_total_usd = (SELECT sum(cost_usd) FROM cost_lines WHERE call_id = $1), cost_basis = 'measured' WHERE id = $1`, [callId]);
  await notifyCall("fumifaster", callId, "cost");
}

test("the admin sees the call's cost rise live; an owner receives no dollar amounts", async ({ page, browser }) => {
  const callId = await plantCall("fumifaster", "e2e_cost", { status: "live", caller: "••••5555", lines: [["agent", "Hola."]] });
  await viewAsAdmin(page, "Fumifaster");
  await page.goto(`/calls/${callId}`);

  await addCost(callId, 1, "0.003456");
  await expect(page.getByTestId("cost-total")).toHaveText("$0.0035", { timeout: 3000 });
  await addLine(callId, "fumifaster", 2, "caller", "¿Precio?");
  await addCost(callId, 2, "0.005822");
  await expect(page.getByTestId("cost-total")).toHaveText("$0.0093", { timeout: 3000 });
  const [{ total }] = await sql<{ total: string }>(`SELECT cost_total_usd::text AS total FROM calls WHERE id = $1`, [callId]);
  expect(Number(total).toFixed(4)).toBe("0.0093");

  const owner = await (await browser.newContext()).newPage();
  await signIn(owner, OWNER);
  const details = owner.waitForResponse((r) => r.url().includes("_serverFn") && r.url().includes(callId));
  await owner.goto(`/calls/${callId}`);
  const body = await (await details).text();
  expect(body).not.toContain("0.009278");
  await expect(owner.getByTestId("transcript").locator("li")).toHaveCount(2);
  expect(await owner.locator("body").innerText()).not.toContain("$");
});

test("the score appears without a reload; evidence highlights the line; a rating is saved", async ({ page }) => {
  const callId = await plantCall("fumifaster", "e2e_score", {
    caller: "••••6666",
    lines: [
      ["agent", "Hola."],
      ["caller", "¿Cuánto cuesta?"],
      ["agent", "No tengo precios confirmados."],
    ],
  });
  await signIn(page, OWNER);
  await page.goto(`/calls/${callId}`);
  await expect(page.getByText("Not scored yet")).toBeVisible();

  const criteria = { accuracy: { rating: 4, reason: "Correcto.", lines: [3], weight: 35 }, rules: { rating: 5, reason: "Sin precios.", lines: [3], weight: 25 } };
  await sql(`INSERT INTO call_scores (call_id, tenant_id, overall, criteria, flags, rubric_version, model) VALUES ($1, 'fumifaster', 81, $2, '[]', 'v1', 'fake-reviewer-v1')`, [callId, criteria]);
  await notifyCall("fumifaster", callId, "score");
  await expect(page.getByTestId("score-overall")).toHaveText("81", { timeout: 3000 });

  // The criteria and their evidence live on the Score tab; an evidence link opens the transcript.
  await page.getByRole("tab", { name: "Score" }).click();
  await page.getByTestId("evidence-link").first().click();
  await expect(page.locator('[data-seq="3"][data-highlighted="true"]')).toBeVisible();

  await page.getByRole("button", { name: /Agree/ }).click();
  await page.getByRole("textbox", { name: "Note (optional)" }).fill("Bien.");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("rating-saved")).toBeVisible();
  const ratings = await sql<{ thumbs_up: boolean; note: string }>(`SELECT thumbs_up, note FROM call_ratings WHERE call_id = $1`, [callId]);
  expect(ratings).toEqual([{ thumbs_up: true, note: "Bien." }]);
});

test("follow-ups: sent from the inbox appears on the board in a second browser, moves to Done, the inbox shows it; no transcript text on the board", async ({ browser }) => {
  const lines: Array<["agent" | "caller", string]> = [
    ["agent", "Hola, ¿en qué le ayudo?"],
    ["caller", "Necesito que me llamen mañana."],
  ];
  const callId = await plantCall("fumifaster", "e2e_followup", { caller: "••••7777", topic: "Llamar mañana", lines });
  const board = await (await browser.newContext()).newPage();
  const inbox = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  await signIn(board, OWNER);
  await signIn(inbox, OWNER);
  await board.goto("/follow-ups");
  await inbox.goto(`/calls/${callId}`);

  await inbox.getByTestId("send-to-follow-ups").first().click();
  const card = board.getByTestId("column-to_call_back").getByTestId("follow-up-card").filter({ hasText: "••••7777" });
  await expect(card).toBeVisible({ timeout: 3000 });

  await card.getByRole("button", { name: "Done" }).click();
  await expect(board.getByTestId("column-done").getByTestId("follow-up-card").filter({ hasText: "••••7777" })).toBeVisible();
  await expect(inbox.getByTestId("follow-up-status").first()).toContainText("Done", { timeout: 3000 });

  await board.getByTestId("column-done").getByTestId("follow-up-card").filter({ hasText: "••••7777" }).locator("button").first().click();
  await expect(board.getByTestId("follow-up-drawer")).toBeVisible();
  const text = await board.locator("body").innerText();
  for (const [, said] of lines) expect(text).not.toContain(said);
  const [{ follow_up }] = await sql<{ follow_up: string }>(`SELECT follow_up FROM calls WHERE id = $1`, [callId]);
  expect(follow_up).toBe("done");
});
