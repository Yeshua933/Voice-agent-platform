import { test } from "node:test";
import assert from "node:assert/strict";
import { buildInstructions, greeting } from "../src/agent.js";
import { fumifaster } from "../src/businesses/fumifaster.js";
import { CallRegistry } from "../src/call-registry.js";

test("prompt contains business context and restrictions", () => {
  const prompt = buildInstructions(fumifaster);
  assert.match(prompt, /Fumifaster/);
  assert.match(prompt, /No inventes precios/);
  assert.match(prompt, /no recopiles datos personales/);
  assert.equal(greeting(fumifaster).type, "response.create");
});

test("duplicate webhooks share one accept attempt", async () => {
  const registry = new CallRegistry();
  let count = 0;
  const accept = async () => { count++; };
  await Promise.all([registry.acceptOnce("call1", accept), registry.acceptOnce("call1", accept)]);
  await registry.acceptOnce("call1", accept);
  assert.equal(count, 1);
});

test("failed accepts can be retried; capacity is bounded", async () => {
  const registry = new CallRegistry(1);
  await assert.rejects(registry.acceptOnce("call1", async () => { throw new Error("test"); }));
  await registry.acceptOnce("call1", async () => {});
  await assert.rejects(registry.acceptOnce("call2", async () => {}), /capacity/);
});
