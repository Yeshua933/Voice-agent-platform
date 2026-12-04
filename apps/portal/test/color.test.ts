// Branding colours (P11): the contrast rules that keep a business's portal readable.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DARK_BG, LIGHT_BG, MIN_CONTRAST, accentProblem, contrast, darkVariant, suggestDarker } from "../src/lib/color";

test("contrast matches WCAG reference values", () => {
  assert.equal(contrast("#000000", "#ffffff").toFixed(1), "21.0");
  assert.equal(contrast("#ffffff", "#ffffff").toFixed(1), "1.0");
  assert.equal(contrast("#2563eb", "#ffffff").toFixed(2), "5.17");
});

test("light accents are refused with a darker suggestion that passes", () => {
  for (const light of ["#16a34a", "#facc15", "#60a5fa", "#ffffff"]) {
    const problem = accentProblem(light);
    assert.ok(problem?.startsWith("Too light"), light);
    assert.ok(contrast(suggestDarker(light), LIGHT_BG) >= MIN_CONTRAST, light);
  }
});

test("readable accents pass, and malformed input is refused", () => {
  for (const ok of ["#15803d", "#2563eb", "#7c3aed", "#000000"]) assert.equal(accentProblem(ok), null, ok);
  for (const bad of ["blue", "#fff", "#12345g", ""]) assert.ok(accentProblem(bad), bad);
});

test("every accepted accent gets a dark-mode shade that reads on the dark background", () => {
  for (const accent of ["#15803d", "#2563eb", "#7c3aed", "#b91c1c", "#000000", "#1e3a8a"]) {
    assert.ok(contrast(darkVariant(accent), DARK_BG) >= MIN_CONTRAST, accent);
  }
});
