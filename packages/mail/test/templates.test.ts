// Email templates (billing plan B8, tested in B14): every template in both languages, saying why
// it was sent, with the reader's data escaped.
import assert from "node:assert/strict";
import { test } from "node:test";
import { TEMPLATES, render } from "../src/templates.js";
import { localeForTimezone, outboxCopy } from "../src/send.js";

const data = { business: "Plomería <Ruiz>", url: "https://portal.test/x?a=1&b=2", date: "1 ene", days: 7, used: 8, included: 10, limit: 20, amount: "MXN 1.00", role: "Admin", plan: "P", oldAmount: "1", newAmount: "2", detail: "d" };

test("every template renders in Spanish and English, with why it was sent", () => {
  for (const template of TEMPLATES) {
    for (const locale of ["es-MX", "en-US"] as const) {
      const r = render(template, locale, data);
      assert.ok(r.subject.length > 3, `${template} ${locale} subject`);
      assert.match(r.text, /—/, `${template} ${locale} has the why line`);
      assert.match(r.html, new RegExp(`lang="${locale}"`));
    }
  }
});

test("Spanish and English differ (no English leaking into Spanish) except for staff-only alerts", () => {
  for (const template of TEMPLATES.filter((t) => t !== "cost_alert")) {
    assert.notEqual(render(template, "es-MX", data).subject, render(template, "en-US", data).subject, template);
  }
});

test("the reader's data is escaped in HTML", () => {
  const r = render("welcome", "en-US", data);
  assert.ok(r.html.includes("Plomería &lt;Ruiz&gt;"));
  assert.ok(!r.html.includes("<Ruiz>"));
  assert.ok(r.html.includes('href="https://portal.test/x?a=1&amp;b=2"'));
});

test("unknown templates are refused", () => {
  assert.throws(() => render("nope", "en-US", data), /Unknown email template/);
});

test("the G6 default by time zone: Mexico is es-MX, elsewhere en-US", () => {
  assert.equal(localeForTimezone("America/Cancun"), "es-MX");
  assert.equal(localeForTimezone("America/New_York"), "en-US");
  assert.equal(localeForTimezone(null), "en-US");
});

test("production outbox never stores authentication links, including HTML-escaped query strings", () => {
  for (const template of ["sign_in_link", "signup_verify"]) {
    const input = { template, locale: "en-US" as const, data: { business: "Test", url: "https://portal.test/?token=example&callbackURL=/calls" }, to: "a@example.com", dedupeKey: "test" };
    assert.doesNotMatch(JSON.stringify(outboxCopy(input, true)), /token=|callbackURL/);
    assert.match(outboxCopy(input, false).html, /token=example&amp;callbackURL/);
    assert.match(render(template, input.locale, input.data).text, /token=example&callbackURL/);
  }
});
