// Billing and onboarding rules in the database (billing plan B14): minutes and limits, held days,
// notices once per period, budget alerts once, plan features, the language order, and the
// go-live checklist. Needs the local container: npm run db:up.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { sql } from "drizzle-orm";
import { createPool, withAdmin } from "../src/client.js";
import { connectionString, loadConfig } from "../src/config.js";
import { checkBudgets } from "../src/cost-guard.js";
import { featureStates } from "../src/features.js";
import { browserLocale, businessLocale, resolveLocale, saveCountryLocales, suggestCountry } from "../src/locale.js";
import { allowTestCaller, onboardingAllowsCall, goLive, onboardingStatus, startOnboarding } from "../src/onboarding.js";
import { DEMO_TENANT_ID, FUMIFASTER_TENANT_ID } from "../src/seed.js";
import { resetDatabase } from "../src/setup.js";
import { checkUsageNotices, noticesFor, usageSummary } from "../src/usage.js";

const config = loadConfig();
const database = config.testDatabase;
let pool: ReturnType<typeof createPool>;
const run = (q: ReturnType<typeof sql>) => withAdmin(pool, (db) => db.execute(q));

let n = 0;
/** An ended (or other) call of `seconds` that started `hoursAgo` hours ago. */
async function addCall(tenantId: string, seconds: number, opts: { status?: string; hoursAgo?: number; to?: string } = {}) {
  const to = opts.to ?? (tenantId === FUMIFASTER_TENANT_ID ? "+16895881826" : "+15555550100");
  const ago = Math.round((opts.hoursAgo ?? 1) * 60);
  await run(sql`
    INSERT INTO calls (tenant_id, openai_call_id, status, called_number, caller_masked, context_version_id, started_at, ended_at)
    SELECT ${tenantId}, ${`rtc_rules_${n++}`}, ${opts.status ?? "ended"}::call_status, ${to}, '••••0000', v.id,
           now() - make_interval(mins => ${ago}), now() - make_interval(mins => ${ago}) + make_interval(secs => ${seconds})
      FROM context_versions v WHERE v.tenant_id = ${tenantId} AND v.status = 'published'`);
}

before(async () => {
  await resetDatabase(config, database);
  pool = createPool(connectionString(config, "runtime", database));
  // Fumifaster: 10 included minutes, at most 5 extra, a period that started yesterday.
  await run(sql`UPDATE subscriptions SET included_minutes = 10, extra_minutes_limit = 5,
    current_period_start = now() - interval '1 day', current_period_end = now() + interval '29 days' WHERE tenant_id = ${FUMIFASTER_TENANT_ID}`);
});
after(async () => {
  await pool?.end();
});

describe("minutes and limits", () => {
  test("only ended calls count, each rounded up to the started minute", async () => {
    await addCall(FUMIFASTER_TENANT_ID, 61); // 2 minutes
    await addCall(FUMIFASTER_TENANT_ID, 120); // 2 minutes
    await addCall(FUMIFASTER_TENANT_ID, 300, { status: "failed" }); // never counts
    await addCall(FUMIFASTER_TENANT_ID, 300, { status: "abandoned" }); // never counts
    const u = (await usageSummary(pool, FUMIFASTER_TENANT_ID))!;
    assert.equal(u.usedMinutes, 4);
    assert.equal(u.extraMinutes, 0);
    assert.equal(u.chargeableExtraMinutes, 0);
  });

  test("extra minutes are charged up to the owner's limit and never past it", async () => {
    await addCall(FUMIFASTER_TENANT_ID, 9 * 60); // used 13 → 3 extra
    let u = (await usageSummary(pool, FUMIFASTER_TENANT_ID))!;
    assert.equal(u.extraMinutes, 3);
    assert.equal(u.chargeableExtraMinutes, 3);
    await addCall(FUMIFASTER_TENANT_ID, 20 * 60, { hoursAgo: 0.5 }); // used 33 → 23 extra, limit 5
    u = (await usageSummary(pool, FUMIFASTER_TENANT_ID))!;
    assert.equal(u.extraMinutes, 23);
    assert.equal(u.chargeableExtraMinutes, 5);
  });

  test("a held day is not charged until staff release it", async () => {
    const days = (await usageSummary(pool, FUMIFASTER_TENANT_ID))!.days.map((d) => d.day);
    const today = days[days.length - 1]!;
    // Hold the busiest day: what is left of it is not chargeable.
    await run(sql`INSERT INTO usage_holds (subject_tenant_id, day, minutes, usual_minutes) VALUES (${FUMIFASTER_TENANT_ID}, ${today}::date, 33, 0)`);
    let u = (await usageSummary(pool, FUMIFASTER_TENANT_ID))!;
    assert.ok(u.heldMinutes > 0);
    assert.equal(u.chargeableExtraMinutes, Math.min(Math.max(0, u.usedMinutes - u.heldMinutes - 10), 5));
    assert.ok(u.chargeableExtraMinutes < 5);
    await run(sql`UPDATE usage_holds SET status = 'released' WHERE subject_tenant_id = ${FUMIFASTER_TENANT_ID}`);
    u = (await usageSummary(pool, FUMIFASTER_TENANT_ID))!;
    assert.equal(u.heldMinutes, 0);
    assert.equal(u.chargeableExtraMinutes, 5);
    await run(sql`UPDATE usage_holds SET status = 'waived' WHERE subject_tenant_id = ${FUMIFASTER_TENANT_ID}`);
    assert.ok((await usageSummary(pool, FUMIFASTER_TENANT_ID))!.heldMinutes > 0, "waived minutes are never charged");
  });

  test("notices: 80% and 100% of included minutes, 80% of the extra limit, once per period", async () => {
    assert.deepEqual(noticesFor({ usedMinutes: 7, includedMinutes: 10, extraMinutes: 0, extraLimit: 5 }), []);
    assert.deepEqual(noticesFor({ usedMinutes: 8, includedMinutes: 10, extraMinutes: 0, extraLimit: 5 }), ["included_80"]);
    assert.deepEqual(noticesFor({ usedMinutes: 14, includedMinutes: 10, extraMinutes: 4, extraLimit: 5 }), ["included_80", "included_100", "extra_80"]);
    assert.deepEqual(noticesFor({ usedMinutes: 14, includedMinutes: 10, extraMinutes: 4, extraLimit: 0 }), ["included_80", "included_100"], "no extra notice when extras are off");
    const first = await checkUsageNotices(pool);
    assert.ok(first >= 3);
    assert.equal(await checkUsageNotices(pool), 0);
  });
});

describe("platform budget", () => {
  test("alerts at each threshold, once", async () => {
    await run(sql`INSERT INTO platform_settings (key, value, updated_by) VALUES ('cost_guard', ${JSON.stringify({ dailyBudgetUsd: 1, monthlyBudgetUsd: 100, stopNewCallsAtBudget: false, maxCallMinutes: 15, repeatCallerLimit: 5, repeatCallerWindowMinutes: 10, businessMonthlyAlertUsd: 1000 })}::jsonb, 'test')
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`);
    await run(sql`INSERT INTO cost_lines (tenant_id, call_id, part, provider, quantities, cost_usd, basis, at)
      SELECT ${FUMIFASTER_TENANT_ID}, c.id, 'turn', 'openai', '{}'::jsonb, 0.85, 'measured', now() FROM calls c WHERE c.tenant_id = ${FUMIFASTER_TENANT_ID} LIMIT 1`);
    const raised = await checkBudgets(pool);
    assert.equal(raised, 2, "50% and 80% of the daily budget");
    assert.equal(await checkBudgets(pool), 0, "each alert once");
  });
});

describe("plans and features", () => {
  test("the plan decides a feature after the kill switch and the business's own setting", async () => {
    await run(sql`INSERT INTO plan_features (plan_key, feature_key, enabled) VALUES ('piloto', 'branding', true) ON CONFLICT (plan_key, feature_key) DO UPDATE SET enabled = true`);
    assert.equal((await featureStates(pool, DEMO_TENANT_ID)).branding, true, "the pilot plan turns branding on");
    await run(sql`INSERT INTO tenant_features (tenant_id, key, enabled, updated_by) VALUES (${DEMO_TENANT_ID}, 'branding', false, 'test')`);
    assert.equal((await featureStates(pool, DEMO_TENANT_ID)).branding, false, "the business's own setting wins");
    await run(sql`DELETE FROM tenant_features WHERE tenant_id = ${DEMO_TENANT_ID} AND key = 'branding'`);
    await run(sql`UPDATE features SET killed = true WHERE key = 'branding'`);
    assert.equal((await featureStates(pool, DEMO_TENANT_ID)).branding, false, "the kill switch wins over the plan");
    await run(sql`UPDATE features SET killed = false WHERE key = 'branding'`);
    await run(sql`DELETE FROM plan_features WHERE plan_key = 'piloto' AND feature_key = 'branding'`);
  });
});

describe("language", () => {
  test("person, then business, then country default, then browser, then en-US", () => {
    assert.equal(resolveLocale({ person: "en-US", business: "es-MX", country: "MX", browser: "es" }), "en-US");
    assert.equal(resolveLocale({ business: "es-MX", country: "US", browser: "en" }), "es-MX");
    assert.equal(resolveLocale({ country: "MX", browser: "en-US" }), "es-MX");
    assert.equal(resolveLocale({ country: "MX", countryLocales: { MX: "en-US" } }), "en-US");
    assert.equal(resolveLocale({ country: "FR", browser: "es-AR,es;q=0.9" }), "es-MX");
    assert.equal(resolveLocale({ browser: "fr-FR" }), "en-US");
    assert.equal(resolveLocale({ person: "fr-FR" }), "en-US", "unsupported choices are ignored");
  });

  test("country suggestion and browser language", () => {
    assert.equal(suggestCountry("+529981234567", null), "MX");
    assert.equal(suggestCountry(null, "America/Cancun"), "MX");
    assert.equal(suggestCountry("+12125550100", "America/New_York"), "US");
    assert.equal(suggestCountry(null, "Europe/Paris"), null);
    assert.equal(browserLocale("en-GB,en;q=0.8"), "en-US");
    assert.equal(browserLocale(""), null);
  });

  test("a business follows its country default until it chooses its own", async () => {
    assert.equal(await businessLocale(pool, FUMIFASTER_TENANT_ID), "es-MX", "Cancún → Mexico → es-MX");
    await saveCountryLocales(pool, { MX: "en-US" }, "test");
    assert.equal(await businessLocale(pool, FUMIFASTER_TENANT_ID), "en-US");
    await run(sql`UPDATE tenants SET locale = 'es-MX' WHERE id = ${FUMIFASTER_TENANT_ID}`);
    assert.equal(await businessLocale(pool, FUMIFASTER_TENANT_ID), "es-MX", "its own choice wins");
    await saveCountryLocales(pool, { MX: "es-MX" }, "test");
  });
});

describe("onboarding and go-live", () => {
  test("steps come from the business's data; going live is refused until every check passes", async () => {
    await startOnboarding(pool, DEMO_TENANT_ID, "staff@test");
    let s = await onboardingStatus(pool, DEMO_TENANT_ID);
    assert.equal(s.stage, "setup");
    const refused = await goLive(pool, DEMO_TENANT_ID, "staff@test");
    assert.equal(refused.ok, false);
    assert.ok(!refused.ok && refused.missing.includes("test_call") && refused.missing.includes("team"));

    // A call to a number that is not the business's does not count as the test call.
    await addCall(DEMO_TENANT_ID, 60, { to: "+15555559999" });
    assert.equal((await onboardingStatus(pool, DEMO_TENANT_ID)).steps.find((x) => x.key === "test_call")!.done, false);
    await run(sql`UPDATE onboarding SET working_alone = true WHERE subject_tenant_id = ${DEMO_TENANT_ID}`);
    await run(sql`UPDATE context_versions SET profile = profile || '{"greetingDisclosure": "Esta llamada se transcribe."}'::jsonb WHERE tenant_id = ${DEMO_TENANT_ID} AND status = 'published'`);
    const caller = "+15555550199";
    assert.equal(await onboardingAllowsCall(pool, DEMO_TENANT_ID, caller), false);
    assert.equal(await allowTestCaller(pool, DEMO_TENANT_ID, caller, "staff@test"), true);
    assert.equal(await onboardingAllowsCall(pool, DEMO_TENANT_ID, caller), true);
    assert.equal(await onboardingAllowsCall(pool, DEMO_TENANT_ID, null), false);
    assert.equal(await onboardingAllowsCall(pool, DEMO_TENANT_ID, "+15555550198"), false);
    await run(sql`UPDATE platform_settings SET updated_at = now() - interval '11 minutes' WHERE key = 'onboarding-test:demo'`);
    assert.equal(await onboardingAllowsCall(pool, DEMO_TENANT_ID, caller), false);
    await addCall(DEMO_TENANT_ID, 60);
    s = await onboardingStatus(pool, DEMO_TENANT_ID);
    const notDone = s.steps.filter((x) => !x.done).map((x) => x.key);
    assert.deepEqual(notDone.filter((k) => k !== "owner_signed_in"), []);
    assert.ok(s.steps.find((x) => x.key === "test_call")!.at, "the first time a step is done is recorded");

    const results = await Promise.all([goLive(pool, DEMO_TENANT_ID, "staff@test"), goLive(pool, DEMO_TENANT_ID, "staff@test")]);
    assert.deepEqual(results, [{ ok: true }, { ok: true }]);
    assert.equal(await onboardingAllowsCall(pool, DEMO_TENANT_ID, null), true);
    s = await onboardingStatus(pool, DEMO_TENANT_ID);
    assert.equal(s.stage, "live");
    const audit = await withAdmin(pool, (db) => db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM admin_audit WHERE action = 'went_live' AND subject_tenant_id = ${DEMO_TENANT_ID}`));
    assert.equal(audit.rows[0]!.n, 1);
  });

  test("a business with no onboarding record predates onboarding and counts as live", async () => {
    assert.equal((await onboardingStatus(pool, FUMIFASTER_TENANT_ID)).stage, "live");
  });
});
