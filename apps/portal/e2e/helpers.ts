// Shared helpers for the portal browser tests: the test database and sign-in.
import { expect, type Page } from "@playwright/test";
import pg from "pg";
import { connectionString, loadConfig } from "@vap/db";
import { E2E_PASSWORD } from "../playwright.config";

export const OWNER = "owner@fumifaster.test";
export const DEMO_OWNER = "owner@demo.test";
export const ADMIN = "admin@platform.test";

let client: pg.Client | null = null;

/** Owner connection to the test database (bypasses row-level security: test setup only). */
export async function db(): Promise<pg.Client> {
  if (!client) {
    const config = loadConfig();
    client = new pg.Client({ connectionString: connectionString(config, "owner", config.testDatabase) });
    await client.connect();
  }
  return client;
}

export async function sql<T extends pg.QueryResultRow = Record<string, unknown>>(text: string, values: unknown[] = []): Promise<T[]> {
  return (await (await db()).query<T>(text, values)).rows;
}

/** Sign in through the development password endpoint; the browser context keeps the cookie. */
export async function signIn(page: Page, email: string) {
  const res = await page.request.post("/api/auth/sign-in/email", { data: { email, password: E2E_PASSWORD } });
  expect(res.ok(), `sign in as ${email}`).toBeTruthy();
}

/** A call for a business, with lines (agent/caller alternating as given). Returns its ID. */
export async function plantCall(
  tenantId: "fumifaster" | "demo",
  openaiCallId: string,
  opts: { status?: string; caller?: string; topic?: string; lines?: Array<["agent" | "caller", string]>; minutesAgo?: number } = {},
): Promise<string> {
  const number = tenantId === "fumifaster" ? "+16895881826" : "+15555550100";
  const [{ id }] = await sql<{ id: string }>(
    `INSERT INTO calls (tenant_id, openai_call_id, status, called_number, caller_masked, topic, context_version_id, started_at, ended_at)
     SELECT $1, $2, $3::call_status, $4, $5, $6, v.id, now() - make_interval(mins => $7::int),
            CASE WHEN $3 IN ('live', 'ringing') THEN NULL ELSE now() - make_interval(mins => $7::int) + interval '2 minutes' END
       FROM context_versions v WHERE v.tenant_id = $1 AND v.status = 'published'
     RETURNING id`,
    [tenantId, openaiCallId, opts.status ?? "ended", number, opts.caller ?? "••••0000", opts.topic ?? null, opts.minutesAgo ?? 5],
  );
  for (const [i, [speaker, text]] of (opts.lines ?? []).entries()) await addLine(id!, tenantId, i + 1, speaker, text, false);
  return id!;
}

/** Add a transcript line and tell the portal, exactly as the agent does. */
export async function addLine(callId: string, tenantId: string, seq: number, speaker: "agent" | "caller", text: string, notify = true) {
  await sql(
    `INSERT INTO transcript_lines (call_id, tenant_id, seq, speaker, source, text) VALUES ($1, $2, $3, $4, $5, $6)`,
    [callId, tenantId, seq, speaker, speaker === "caller" ? "transcription" : "agent", text],
  );
  if (notify) await notifyCall(tenantId, callId, "line", seq);
}

export async function notifyCall(tenantId: string, callId: string, kind: string, seq: number | null = null) {
  await sql(`SELECT pg_notify('call_events', $1)`, [JSON.stringify({ tenant_id: tenantId, call_id: callId, kind, seq })]);
}

/** Sign in as any user through the email link the portal keeps in the outbox (development). */
export async function signInByLink(page: Page, email: string, callbackURL = "/calls") {
  await page.goto("/sign-in");
  await page.waitForLoadState("networkidle");
  const status = await page.evaluate(
    async ([e, cb]) => (await fetch("/api/auth/sign-in/magic-link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: e, callbackURL: cb }) })).status,
    [email, callbackURL] as const,
  );
  expect(status, `sign-in link for ${email}`).toBe(200);
  const [mail] = await sql<{ text: string }>("SELECT text FROM email_outbox WHERE template = 'sign_in_link' AND to_email = $1 ORDER BY id DESC LIMIT 1", [email.toLowerCase()]);
  await page.goto(mail!.text.match(/https?:\/\/\S+/)![0]);
  await page.waitForURL((url) => !url.pathname.startsWith("/api/"));
  await page.waitForLoadState("networkidle");
}

/** Add a business in the console (Add a business), as platform staff. */
export async function createBusiness(page: Page, b: { id: string; name: string; phone: string; owner: string; timezone?: string; plan?: string }) {
  await page.goto("/console/new");
  await page.waitForLoadState("networkidle");
  await page.locator("input[name=id]").fill(b.id);
  await page.locator("input[name=name]").fill(b.name);
  if (b.timezone) await page.locator("input[name=timezone]").fill(b.timezone);
  await page.locator("input[name=phone]").fill(b.phone);
  await page.locator("input[name=ownerEmail]").fill(b.owner);
  if (b.plan) await page.locator("select[name=planKey]").selectOption(b.plan);
  await page.getByRole("button", { name: "Create business" }).click();
  await expect(page.getByRole("status")).toContainText("was created");
}

/** A non-placeholder plan with a trial (placeholder plans cannot be bought, gate G1). */
export async function addTestPlan(key: string, price: number, trialDays: number, sort = 95) {
  await sql(
    `INSERT INTO plans (key, name, price_mxn, included_minutes, overage_mxn_per_minute, default_extra_minutes_limit, trial_days, trial_minutes, active, public, placeholder, sort)
     VALUES ($1, $2, $3, 100, 4, 50, $4, 20, true, true, false, $5) ON CONFLICT (key) DO NOTHING`,
    [key, `Plan ${key}`, price, trialDays, sort],
  );
}
