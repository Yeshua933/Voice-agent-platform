import assert from "node:assert/strict";
import { test } from "node:test";
import { HOTEL_DEMO_DASHBOARD, PRESET_WIDGETS, defaultDashboardConfig, resolveDashboardConfig } from "../src/index.js";

test("industry defaults return hotel, service, standard, and Hoteles Brisa Nopal demo presets", () => {
  const demo = defaultDashboardConfig("hotel", "brisa-nopal-demo");
  assert.equal(demo.preset, "hotel");
  assert.equal(demo.focusTitle, HOTEL_DEMO_DASHBOARD.focusTitle);
  assert.equal(demo.focusItems?.length, 4);
  assert.ok(demo.widgets.includes("onboarding"));
  assert.ok(demo.widgets.includes("highlights"));

  assert.deepEqual(defaultDashboardConfig("pest_control").widgets, [...PRESET_WIDGETS.service]);
  assert.deepEqual(defaultDashboardConfig(null).widgets, [...PRESET_WIDGETS.default]);
});

test("resolveDashboardConfig deduplicates widgets, ignores unknown keys, and preserves custom highlights", () => {
  const resolved = resolveDashboardConfig({
    preset: "custom",
    widgets: ["kpis", "unknown_widget", "kpis", "highlights", "recent_calls"],
    focusTitle: "  My Hotel Notes  ",
    focusItems: [
      { label: "Pool", detail: "Open 8am–9pm" },
      { label: "", detail: "ignored" },
    ],
  });
  assert.equal(resolved.preset, "custom");
  assert.deepEqual(resolved.widgets, ["kpis", "highlights", "recent_calls"]);
  assert.equal(resolved.focusTitle, "My Hotel Notes");
  assert.deepEqual(resolved.focusItems, [{ label: "Pool", detail: "Open 8am–9pm" }]);
});

test("resolveDashboardConfig falls back cleanly when stored config is empty or invalid", () => {
  const fallback = resolveDashboardConfig({ widgets: ["not_real"] }, "hotel", "brisa-nopal-demo");
  assert.deepEqual(fallback.widgets, HOTEL_DEMO_DASHBOARD.widgets);
});
