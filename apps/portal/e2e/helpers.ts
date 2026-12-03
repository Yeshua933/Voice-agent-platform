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
