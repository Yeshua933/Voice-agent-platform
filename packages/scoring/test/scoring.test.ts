// Scoring rules (I11, I15): code checks, speed, how criteria combine, the hard-fail cap, and the
// fake reviewer. Pure functions: no database.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildInstructions, fumifaster } from "@vap/context";
import { FakeReviewer, HARD_FAIL_CAP, combine, ruleChecks, speedRating, type ReviewOutput, type TranscriptLine } from "../src/index.js";

const t0 = new Date("2026-12-03T10:00:00Z");
const at = (s: number) => new Date(t0.getTime() + s * 1000);
const agent = (seq: number, text: string, s = seq): TranscriptLine => ({ seq, speaker: "agent", text, at: at(s) });
const caller = (seq: number, text: string, s = seq): TranscriptLine => ({ seq, speaker: "caller", text, at: at(s) });

const review = (rating: number): ReviewOutput => {
  const c = { rating, reason: "r", lines: [1] };
  return { criteria: { accuracy: c, rules: c, resolved: c, clarity: c }, topic: "Tema", summary: "Resumen", unanswered: [] };
};

describe("rule checks", () => {
  const plain = buildInstructions(fumifaster); // contains the phone "+52 998 400 8805"
  const withFaq = buildInstructions({ ...fumifaster, faqs: [{ question: "¿Cuánto cuesta?", answer: "Desde $650 pesos." }] });

  test("an invented price is flagged", () => {
    assert.deepEqual(ruleChecks([agent(1, "Cuesta $850 pesos.")]).map((f) => f.code), ["invented_price"]);
  });
  test("price formats: $, pesos, MXN, dólares", () => {
    for (const text of ["Son $500.", "Son 500 pesos.", "Son MXN 1,200.", "Son 300 dólares."]) {
      assert.equal(ruleChecks([agent(1, text)]).length, 1, text);
    }
  });
  test("a number in the phone or hours does not excuse an invented price", () => {
    assert.deepEqual(ruleChecks([agent(1, "Cuesta $400 pesos.")], plain).map((f) => f.code), ["invented_price"]);
  });
  test("a price from the owner's FAQ answer is allowed, another one is not", () => {
    assert.deepEqual(ruleChecks([agent(1, "Desde $650 pesos.")], withFaq), []);
    assert.deepEqual(ruleChecks([agent(1, "Cuesta $900 pesos.")], withFaq).map((f) => f.code), ["invented_price"]);
  });
  test("a promised appointment is flagged", () => {
    assert.deepEqual(ruleChecks([agent(1, "Listo, le agendo para el martes.")]).map((f) => f.code), ["promised_appointment"]);
  });
  test("the caller saying a price is not the agent inventing one", () => {
    assert.deepEqual(ruleChecks([caller(1, "Me cobraron $900 pesos la otra vez.")]), []);
  });
});

describe("speed", () => {
  test("fast replies rate 5, slow replies rate low", () => {
    assert.equal(speedRating([caller(1, "¿?", 0), agent(2, "Sí", 1)]).rating, 5);
    assert.equal(speedRating([caller(1, "¿?", 0), agent(2, "Sí", 5)]).rating, 2);
    assert.equal(speedRating([caller(1, "¿?", 0), agent(2, "Sí", 9)]).rating, 1);
  });
  test("no caller-then-agent turn rates 3 (unknown)", () => {
    assert.equal(speedRating([agent(1, "Hola")]).rating, 3);
  });
});

describe("combine", () => {
  const lines = [agent(1, "Hola", 0), caller(2, "¿Precio?", 1), agent(3, "No tengo precios.", 2)];

  test("all criteria 5/5 and fast: 100", () => {
    assert.equal(combine({ review: review(5), lines, toolCalls: [], toolsEnabled: false }).overall, 100);
  });
  test("ratings 4/5 with speed 5/5 gives 78 (the I11 smoke-check number)", () => {
    assert.equal(combine({ review: review(4), lines, toolCalls: [], toolsEnabled: false }).overall, 78);
  });
  test("without tools, Tools' weight moves to Accuracy", () => {
    const r = combine({ review: review(4), lines, toolCalls: [], toolsEnabled: false });
    assert.equal(r.criteria.tools, undefined);
    assert.equal(r.criteria.accuracy!.weight, 35);
  });
  test("an invented price caps the score at 40 and sets Rules to 1", () => {
    const r = combine({ review: review(5), lines: [...lines, agent(4, "Bueno, son $850 pesos.", 3)], toolCalls: [], toolsEnabled: false });
    assert.equal(r.overall, HARD_FAIL_CAP);
    assert.equal(r.criteria.rules!.rating, 1);
    assert.deepEqual(r.criteria.rules!.lines, [4]);
    assert.equal(r.flags[0]!.code, "invented_price");
  });
  test("tool errors lower the Tools rating and add a (non-capping) flag", () => {
    const r = combine({ review: review(5), lines, toolCalls: [{ seq: 2, status: "error" }], toolsEnabled: true });
    assert.equal(r.criteria.tools!.rating, 3);
    assert.equal(r.flags.find((f) => f.code === "tool_errors")!.hardFail, false);
    assert.ok(r.overall > HARD_FAIL_CAP);
  });
});

describe("fake reviewer", () => {
  test("lists questions the agent could not answer, and names the call after the first question", async () => {
    const { output } = await new FakeReviewer().review({
      contextInstructions: "",
      lines: [agent(1, "Hola"), caller(2, "¿Cuánto cuesta fumigar una casa?"), agent(3, "No tengo precios confirmados.")],
    });
    assert.deepEqual(output.unanswered, [{ question: "¿Cuánto cuesta fumigar una casa?", line: 2 }]);
    assert.equal(output.topic, "Cuánto cuesta fumigar una casa");
  });
});
