import { test } from "node:test";
import assert from "node:assert/strict";
import { buildInstructions, fumifaster, greeting } from "@vap/context";

test("prompt contains business context and restrictions", () => {
  const prompt = buildInstructions(fumifaster);
  assert.match(prompt, /Fumifaster/);
  assert.match(prompt, /No inventes precios/);
  assert.match(prompt, /no recopiles datos personales/);
  assert.equal(greeting(fumifaster).type, "response.create");
});

test("malformed SIP escapes cannot crash the webhook or route to a fallback number", async () => {
  const { calledNumber, callerNumber } = await import("../src/sip.js");
  assert.equal(calledNumber([{ name: "X-Called-Number", value: "%ZZ" }, { name: "To", value: "sip:+15555550100@test.invalid" }]), null);
  assert.equal(callerNumber([{ name: "From", value: "sip:%ZZ@test.invalid" }]), null);
});
