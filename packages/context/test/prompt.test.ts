// The agent's instructions and greeting (I9, I15, I17): what changes and, as important, what must not.
import assert from "node:assert/strict";
import { test } from "node:test";
import { TOOL_CATALOG, buildInstructions, enabledToolDefinitions, fumifaster, greeting } from "../src/index.js";

test("no FAQs: the instructions are exactly as before FAQs existed", () => {
  const base = buildInstructions(fumifaster);
  assert.equal(buildInstructions({ ...fumifaster, faqs: [] }), base);
  assert.equal(buildInstructions({ ...fumifaster, faqs: [{ question: "¿?", answer: "  " }] }), base, "unanswered rows are ignored");
  assert.ok(!base.includes("Preguntas frecuentes"));
});

test("FAQs add one block after the services line, before the rules", () => {
  const out = buildInstructions({ ...fumifaster, faqs: [{ question: "¿Cuánto cuesta?", answer: "Depende del tamaño." }] });
  const lines = out.split("\n");
  const services = lines.findIndex((l) => l.startsWith("Servicios anunciados"));
  assert.match(lines[services + 1]!, /^Preguntas frecuentes/);
  assert.equal(lines[services + 2], "- P: ¿Cuánto cuesta? R: Depende del tamaño.");
  assert.match(lines[services + 3]!, /^Responde brevemente/);
});

test("the rules against inventing prices and collecting personal data stay in", () => {
  const out = buildInstructions(fumifaster);
  assert.match(out, /No inventes precios/);
  assert.match(out, /no recopiles datos personales/);
});

test("greeting: unchanged without a disclosure; disclosure goes after 'Soy el asistente virtual.'", () => {
  assert.equal(greeting(fumifaster).response.instructions, "Saluda: Hola, gracias por llamar a Fumifaster. Soy el asistente virtual. ¿En qué le puedo ayudar?");
  assert.equal(
    greeting({ ...fumifaster, greetingDisclosure: "Esta llamada se transcribe." }).response.instructions,
    "Saluda: Hola, gracias por llamar a Fumifaster. Soy el asistente virtual. Esta llamada se transcribe. ¿En qué le puedo ayudar?",
  );
  assert.equal(buildInstructions({ ...fumifaster, greetingDisclosure: "x" }), buildInstructions(fumifaster), "instructions do not change");
});

test("only tools in the catalog can be turned on", () => {
  assert.deepEqual(enabledToolDefinitions(["test_lookup", "not_a_tool"]).map((t) => t.name), ["test_lookup"]);
  assert.ok(TOOL_CATALOG.every((t) => typeof t.parameters === "object"));
});

test("English on request keeps a Spanish greeting, factual restrictions and existing defaults", () => {
  const profile = { ...fumifaster, englishOnRequest: true };
  assert.equal(greeting(profile).response.instructions, greeting(fumifaster).response.instructions);
  assert.equal(buildInstructions({ ...fumifaster, englishOnRequest: false }), buildInstructions(fumifaster));
  assert.match(buildInstructions(profile), /cambia a inglés/);
  assert.match(buildInstructions(profile), /No inventes precios/);
  assert.doesNotMatch(buildInstructions({ ...profile, language: "en-US" }), /cambia a inglés/);
});
