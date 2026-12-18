import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  AGENT_UI_PROTOCOL_VERSION,
  InMemoryDailyBudgetStore,
  agentConfigFromEnv,
  buildStandardSystemPrompt,
  compactScreenContext,
  resolveStandardAssistantAccess,
  trimToolJson,
  type ScreenContextSnapshot,
} from "../src/index.js";

const sampleScreen: ScreenContextSnapshot = {
  pathname: "/dashboard",
  surface: "business",
  screenId: "app.dashboard",
  title: "Dashboard",
  layout: "configurable-widget-grid",
  sections: ["kpis", "recent", "tasks"],
  preset: "default",
  visibleWidgets: ["kpis", "recent"],
  summary: { openTasks: 3 },
  availableRoutes: ["/dashboard", "/tasks"],
};

describe("@vap/agent-ui standard protocol", () => {
  test("resolveStandardAssistantAccess enforces owner default-on and client default-off", () => {
    assert.deepEqual(
      resolveStandardAssistantAccess({ isPlatformOwner: true, hasActiveTenant: false, tenantFeatureEnabled: false }),
      { enabled: true, scope: "platform" },
    );
    assert.equal(
      resolveStandardAssistantAccess({ isPlatformOwner: false, hasActiveTenant: true, tenantFeatureEnabled: false }).enabled,
      false,
    );
    assert.deepEqual(
      resolveStandardAssistantAccess({ isPlatformOwner: false, hasActiveTenant: true, tenantFeatureEnabled: true }),
      { enabled: true, scope: "business" },
    );
  });

  test("compactScreenContext stamps protocol version and enforces maxChars budget", () => {
    const out = compactScreenContext(sampleScreen, 250);
    assert.ok(out.length <= 250);
    assert.ok(out.includes(`"v":"${AGENT_UI_PROTOCOL_VERSION}"`));
  });

  test("InMemoryDailyBudgetStore tracks and caps daily tokens per scope", () => {
    const store = new InMemoryDailyBudgetStore();
    assert.equal(store.remaining("tenant:a", 1000), 1000);
    assert.equal(store.record("tenant:a", 400, 1000), 600);
    assert.equal(store.remaining("tenant:b", 1000), 1000);
    assert.equal(store.record("tenant:a", 800, 1000), 0);
  });

  test("agentConfigFromEnv supports ASSISTANT_API_KEY, OPENAI_API_KEY, and local fallback", () => {
    assert.equal(agentConfigFromEnv({}).provider, "local");
    assert.equal(agentConfigFromEnv({ ASSISTANT_API_KEY: "k-1" }).provider, "openai");
    assert.equal(agentConfigFromEnv({ OPENAI_API_KEY: "sk-1", ASSISTANT_MODEL: "gpt-5-nano" }).model, "gpt-5-nano");
    assert.equal(agentConfigFromEnv({ OPENAI_API_KEY: "sk-1", ASSISTANT_PROVIDER: "local" }).provider, "local");
  });

  test("buildStandardSystemPrompt and trimToolJson stay compact", () => {
    const prompt = buildStandardSystemPrompt({
      appName: "Sample App",
      languageLabel: "English",
      roleLabel: "owner",
      scopeLabel: "Acme",
      screen: sampleScreen,
    });
    assert.ok(prompt.includes("Sample App"));
    assert.ok(prompt.includes("SCREEN_CONTEXT="));
    assert.ok(trimToolJson({ big: "x".repeat(500) }, 100).length <= 100);
  });
});
