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
