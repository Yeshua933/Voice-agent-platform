// Billing with the fake Stripe (billing plan B14): signed webhooks applied once, every lifecycle
// arrow, no charge without a confirmed quote, extra minutes reported up to the limit, price-change
// notice, and the emails each event sends. The webhook endpoint here calls handleWebhook directly,
// as the portal's /api/billing/webhook does. Needs the local container: npm run db:up.
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { after, before, describe, test } from "node:test";
import pg from "pg";
import { connectionString, createPool, loadConfig } from "@vap/db";
import { resetDatabase } from "@vap/db/setup";
import { signPayload, startFakeStripe, type FakeStripe } from "@vap/fake-stripe";
import {
  announcePriceChange,
  billingConfig,
  confirmPlanChange,
  handleWebhook,
  lifecycleTick,
  quotePlanChange,
  reportOverage,
  startCheckout,
  stripeClient,
  type BillingConfig,
  type Stripe,
} from "../src/index.js";

const config = loadConfig();
const database = config.testDatabase;
const SECRET = "whsec_billing_tests_only";
const DAY = 86_400_000;
const T = "fumifaster";

let pool: ReturnType<typeof createPool>;
let db: pg.Client;
let hook: Server;
let fake: FakeStripe;
let stripe: Stripe;
let billing: BillingConfig;
const q = async <R extends pg.QueryResultRow>(text: string, values: unknown[] = []) => (await db.query<R>(text, values)).rows;
const sub = async () =>
  (await q<{ status: string; plan_key: string; price_mxn: string; provider_subscription_id: string; past_due_since: Date | null; included_minutes: number; extra_minutes_limit: number; pending_price_mxn: string | null }>(
    "SELECT status::text, plan_key, price_mxn::text, provider_subscription_id, past_due_since, included_minutes, extra_minutes_limit, pending_price_mxn::text FROM subscriptions WHERE tenant_id = $1",
    [T],
  ))[0]!;
const reason = async () => (await q<{ r: string | null }>("SELECT suspended_reason AS r FROM tenants WHERE id = $1", [T]))[0]!.r;
const answers = async () => (await q<{ t: string | null }>("SELECT tenant_for_number('+16895881826') AS t"))[0]!.t;
const mails = async (template: string) => (await q<{ n: number }>("SELECT count(*)::int AS n FROM email_outbox WHERE template = $1 AND subject_tenant_id = $2", [template, T]))[0]!.n;
const ctl = (id: string, action: string) => fetch(`${fake.url}/_fake/subscriptions/${id}/${action}`, { method: "POST" });
const checkout = async (planKey: string) => {
  const { url } = await startCheckout(pool, stripe, billing, { tenantId: T, planKey, email: "owner@fumifaster.test", successUrl: "http://x/ok", cancelUrl: "http://x/no" });
  await fetch(`${url}/complete`, { method: "POST" });
};

before(async () => {
  await resetDatabase(config, database);
  pool = createPool(connectionString(config, "runtime", database));
  db = new pg.Client({ connectionString: connectionString(config, "owner", database) });
  await db.connect();
  await q(`INSERT INTO plans (key, name, price_mxn, included_minutes, overage_mxn_per_minute, default_extra_minutes_limit, trial_days, trial_minutes, active, public, placeholder, sort)
           VALUES ('tplan', 'Test', 299, 10, 4, 5, 7, 20, true, true, false, 90), ('tplan_big', 'Test Big', 599, 10, 4, 5, 0, 0, true, true, false, 91)`);
  // The portal's webhook route, in process.
  hook = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const r = await handleWebhook(pool, stripe, body, (req.headers["stripe-signature"] as string) ?? null, SECRET);
    res.writeHead(r.status, { "Content-Type": "application/json" }).end(JSON.stringify(r));
  });
  await new Promise<void>((resolve) => hook.listen(0, "127.0.0.1", resolve));
  const hookUrl = `http://127.0.0.1:${(hook.address() as { port: number }).port}/`;
  fake = await startFakeStripe({ webhookUrl: hookUrl, webhookSecret: SECRET });
  billing = billingConfig({ FAKE_STRIPE_URL: fake.url } as NodeJS.ProcessEnv);
  stripe = stripeClient(billing);
});
after(async () => {
  await fake?.close();
  hook?.close();
  await db?.end();
  await pool?.end();
});

describe("webhooks", () => {
  test("a bad signature is refused; a replayed or older event changes nothing", async () => {
    await checkout("tplan");
    assert.equal((await sub()).status, "trial");
    const created = fake.events.find((e) => e.type === "customer.subscription.created")!;
    const body = JSON.stringify(created);
    const bad = await fetch((hook.address() as { port: number }) && `http://127.0.0.1:${(hook.address() as { port: number }).port}/`, {
      method: "POST",
      body,
      headers: { "Stripe-Signature": signPayload("whsec_wrong", body) },
    });
    assert.equal(bad.status, 400);
    const before = JSON.stringify(await sub());
    const replay = (await (await fetch(`${fake.url}/_fake/resend/${created.id}`, { method: "POST" })).json()) as { status: number };
    assert.equal(replay.status, 200);
    assert.equal(JSON.stringify(await sub()), before);
    const [row] = await q<{ outcome: string }>("SELECT outcome FROM billing_events WHERE id = $1", [created.id]);
    assert.match(row!.outcome, /^applied/);
    // An event older than the last one applied is ignored.
    const stale = JSON.stringify({ ...created, id: "evt_stale_test", created: Math.floor(Date.now() / 1000) - 3600, data: { object: { ...(created.data as { object: object }).object, status: "canceled" } } });
    const r = (await (await fetch(`http://127.0.0.1:${(hook.address() as { port: number }).port}/`, { method: "POST", body: stale, headers: { "Stripe-Signature": signPayload(SECRET, stale) } })).json()) as { outcome: string };
    assert.match(r.outcome, /^ignored: older/);
    assert.equal((await sub()).status, "trial");
  });
});

describe("subscription lifecycle (every arrow)", () => {
  test("a trial never charges extra minutes, and ends without a charge when no plan is confirmed", async () => {
    const s = await sub();
    assert.equal(s.included_minutes, 20);
    assert.equal(s.extra_minutes_limit, 0);
    const invoices = fake.invoices.length;
    await ctl(s.provider_subscription_id, "end_trial");
    assert.equal((await sub()).status, "canceled");
    assert.equal(fake.invoices.length, invoices, "nothing charged");
    assert.equal(await reason(), "billing: trial ended without a plan");
    assert.equal(await answers(), null, "calls are refused");
  });

  test("choosing a plan again reactivates at once and tells the owner", async () => {
    await checkout("tplan");
    assert.equal((await sub()).status, "active");
    assert.equal(await reason(), null);
    assert.equal(await answers(), T);
    assert.equal(await mails("reactivated"), 1);
    assert.equal(await mails("receipt"), 1);
  });

  test("a failed payment starts the grace period; paying ends it", async () => {
    const id = (await sub()).provider_subscription_id;
    await ctl(id, "fail");
    assert.equal((await sub()).status, "past_due");
    assert.ok((await sub()).past_due_since);
    assert.equal(await mails("payment_failed"), 1);
    await ctl(id, "recover");
    assert.equal((await sub()).status, "active");
    assert.equal((await sub()).past_due_since, null);
  });

  test("the grace period ends unpaid: suspended for billing; paying reactivates", async () => {
    const id = (await sub()).provider_subscription_id;
    await ctl(id, "fail");
    const tick = await lifecycleTick(pool, stripe, billing, new Date(Date.now() + 8 * DAY));
    assert.deepEqual(tick.suspended, [T]);
    assert.equal((await sub()).status, "suspended");
    assert.equal(await reason(), "billing: payment overdue");
    assert.equal(await answers(), null);
    assert.equal(await mails("suspended"), 1);
    await ctl(id, "recover");
    assert.equal((await sub()).status, "active");
    assert.equal(await answers(), T);
  });

  test("a staff suspension is never lifted by a payment", async () => {
    const id = (await sub()).provider_subscription_id;
    await q("UPDATE tenants SET suspended_at = now(), suspended_reason = 'Fraud check' WHERE id = $1", [T]);
    await ctl(id, "fail");
    await ctl(id, "recover");
    assert.equal((await sub()).status, "active");
    assert.equal(await reason(), "Fraud check");
    await q("UPDATE tenants SET suspended_at = NULL, suspended_reason = NULL WHERE id = $1", [T]);
  });

  test("30 more days unpaid cancel the subscription at the provider", async () => {
    const id = (await sub()).provider_subscription_id;
    await ctl(id, "fail");
    await lifecycleTick(pool, stripe, billing, new Date(Date.now() + 8 * DAY));
    const tick = await lifecycleTick(pool, stripe, billing, new Date(Date.now() + 38 * DAY));
    assert.deepEqual(tick.canceled, [T]);
    assert.equal((await sub()).status, "canceled");
    const audit = (await q<{ action: string }>("SELECT action FROM admin_audit WHERE admin_email = 'system:billing' AND subject_tenant_id = $1", [T])).map((a) => a.action);
    assert.ok(audit.some((a) => a.startsWith("canceled")), audit.join(", "));
  });
});

describe("no charge the owner did not see", () => {
  test("a confirm whose amount differs from the quote, or an expired quote, is refused and charges nothing", async () => {
    await checkout("tplan");
    await q("UPDATE subscriptions SET status = 'active' WHERE tenant_id = $1", [T]);
    const quote = await quotePlanChange(pool, stripe, billing, T, "tplan_big");
    assert.equal(quote.kind, "upgrade");
    assert.ok(quote.todayCentavos > 0);
    const invoices = fake.invoices.length;
    const input = { tenantId: T, planKey: "tplan_big", expectedTodayCentavos: quote.todayCentavos - 1, expectedMonthlyCentavos: quote.monthlyCentavos, prorationDate: quote.prorationDate, email: "x@test", successUrl: "http://x", cancelUrl: "http://x" };
    await assert.rejects(confirmPlanChange(pool, stripe, billing, input), /amount changed/);
    await assert.rejects(confirmPlanChange(pool, stripe, billing, { ...input, expectedTodayCentavos: quote.todayCentavos, prorationDate: quote.prorationDate - 700 }), /expired/);
    assert.equal(fake.invoices.length, invoices);
    // The exact quote goes through, and charges exactly what was shown.
    await confirmPlanChange(pool, stripe, billing, { ...input, expectedTodayCentavos: quote.todayCentavos });
    assert.equal(Number(fake.invoices.at(-1)!.total), quote.todayCentavos);
    assert.equal((await sub()).plan_key, "tplan_big");
  });

  test("a downgrade waits for the end of the paid month", async () => {
    const quote = await quotePlanChange(pool, stripe, billing, T, "tplan");
    assert.equal(quote.kind, "downgrade");
    assert.equal(quote.todayCentavos, 0);
    await confirmPlanChange(pool, stripe, billing, { tenantId: T, planKey: "tplan", expectedTodayCentavos: 0, expectedMonthlyCentavos: quote.monthlyCentavos, prorationDate: quote.prorationDate, email: "x@test", successUrl: "http://x", cancelUrl: "http://x" });
    assert.equal((await sub()).plan_key, "tplan_big", "still the paid plan this month");
    await ctl((await sub()).provider_subscription_id, "renew");
    assert.equal((await sub()).plan_key, "tplan");
    assert.equal((await sub()).price_mxn, "299.00");
  });
});

describe("extra minutes", () => {
  test("reported once, never past the limit", async () => {
    // First run moves the extra-minutes line to the current plan's rate; its webhook resets the
    // period, so the test sets its own period afterwards.
    await reportOverage(pool, stripe, billing);
    await q("UPDATE subscriptions SET included_minutes = 10, extra_minutes_limit = 5, current_period_start = now() - interval '1 day', current_period_end = now() + interval '29 days' WHERE tenant_id = $1", [T]);
    await q(`INSERT INTO calls (tenant_id, openai_call_id, status, called_number, caller_masked, context_version_id, started_at, ended_at)
             SELECT $1, 'rtc_overage_1', 'ended', '+16895881826', '••••0000', v.id, now() - interval '5 hours', now() - interval '5 hours' + interval '13 minutes'
               FROM context_versions v WHERE v.tenant_id = $1 AND v.status = 'published'`, [T]);
    let r = (await reportOverage(pool, stripe, billing)).find((x) => x.tenantId === T)!;
    assert.equal(r.reportedNow, 3);
    r = (await reportOverage(pool, stripe, billing)).find((x) => x.tenantId === T)!;
    assert.equal(r.reportedNow, 0, "a second run reports nothing");
    await q(`INSERT INTO calls (tenant_id, openai_call_id, status, called_number, caller_masked, context_version_id, started_at, ended_at)
             SELECT $1, 'rtc_overage_2', 'ended', '+16895881826', '••••0000', v.id, now() - interval '4 hours', now() - interval '4 hours' + interval '30 minutes'
               FROM context_versions v WHERE v.tenant_id = $1 AND v.status = 'published'`, [T]);
    r = (await reportOverage(pool, stripe, billing)).find((x) => x.tenantId === T)!;
    assert.equal(r.reportedNow, 2, "only up to the limit of 5");
    const metered = fake.meterEvents.reduce((n, e) => n + Number((e.payload as { value: string }).value), 0);
    assert.equal(metered, 5);
  });
});

describe("price changes", () => {
  test("announced 30 days ahead, applied after", async () => {
    await q("UPDATE plans SET price_mxn = 349 WHERE key = 'tplan'");
    assert.equal(await announcePriceChange(pool, "tplan"), 1);
    assert.equal((await sub()).pending_price_mxn, "349.00");
    assert.equal(await mails("price_change"), 1);
    assert.equal((await lifecycleTick(pool, stripe, billing, new Date(Date.now() + 10 * DAY))).pricesApplied.length, 0);
    assert.deepEqual((await lifecycleTick(pool, stripe, billing, new Date(Date.now() + 31 * DAY))).pricesApplied, [T]);
    assert.equal((await sub()).price_mxn, "349.00");
  });
});
