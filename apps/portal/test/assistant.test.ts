import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { BUSINESS_ROLE_PERMISSIONS, PLATFORM_ROLE_PERMISSIONS } from "../src/lib/access";
import {
  MAX_SCREEN_CONTEXT_CHARS,
  compactScreenContext,
  resolveAssistantAccess,
  type ScreenContextSnapshot,
} from "../src/lib/assistant-types";
import { extractSelectedEntityFromPath, resolveScreenMeta } from "../src/lib/screen-catalog";
import { assistantConfigFromEnv, buildCompactSystemPrompt, runAssistantTurn } from "../src/server/assistant";
import { buildToolSpecs } from "../src/server/assistant-tools";
import type { PortalUser } from "../src/server/session";

function makeUser(overrides: Partial<PortalUser> = {}): PortalUser {
  return {
    userId: "u-1",
    email: "owner@example.test",
    isPlatformAdmin: false,
    platformRole: null,
    platformPermissions: [],
    memberships: [
      {
        tenantId: "fumifaster",
        name: "Fumifaster",
        role: "owner",
        permissions: [...BUSINESS_ROLE_PERMISSIONS.owner],
      },
    ],
    active: {
      tenantId: "fumifaster",
      name: "Fumifaster",
      role: "owner",
      permissions: [...BUSINESS_ROLE_PERMISSIONS.owner],
    },
    viewingAsAdmin: false,
    features: { follow_ups: true, scoring: true, ai_assistant: false },
    chrome: { suspended: false, billingSuspension: null, billing: null, accent: null, logoKey: null },
    ...overrides,
  };
}

const dashboardScreen: ScreenContextSnapshot = {
  pathname: "/dashboard",
  surface: "business",
  screenId: "business.dashboard",
  title: "Dashboard",
  layout: "configurable-widget-grid",
  sections: ["onboarding", "kpis", "recent_calls", "follow_ups"],
  preset: "default",
  visibleWidgets: ["onboarding", "kpis", "recent_calls", "follow_ups", "usage"],
  summary: { callsToday: 3, openFollowUps: 1 },
  visibleActions: ["switch-preset", "reorder-widgets"],
  availableRoutes: ["/dashboard", "/calls", "/follow-ups", "/context", "/usage"],
};

describe("agent-first assistant access gating", () => {
  test("enabled by default for platform_owner even with empty features and no active business", () => {
    const res = resolveAssistantAccess({ platformRole: "platform_owner", features: {}, hasActiveBusiness: false });
    assert.deepEqual(res, { enabled: true, scope: "platform" });
  });

  test("disabled by default for client business users when ai_assistant is false or missing", () => {
    assert.equal(resolveAssistantAccess({ platformRole: null, features: {}, hasActiveBusiness: true }).enabled, false);
    assert.equal(resolveAssistantAccess({ platformRole: null, features: { ai_assistant: false }, hasActiveBusiness: true }).enabled, false);
  });

  test("enabled for client business users only when ai_assistant feature is explicitly turned on", () => {
    const res = resolveAssistantAccess({ platformRole: null, features: { ai_assistant: true }, hasActiveBusiness: true });
    assert.deepEqual(res, { enabled: true, scope: "business" });
  });

  test("disabled by default for non-owner platform staff (partner, developer, support, billing)", () => {
    for (const role of ["partner", "developer", "support", "billing"] as const) {
      assert.equal(resolveAssistantAccess({ platformRole: role, features: {}, hasActiveBusiness: false }).enabled, false);
      assert.equal(resolveAssistantAccess({ platformRole: role, features: { ai_assistant: false }, hasActiveBusiness: true }).enabled, false);
      assert.equal(resolveAssistantAccess({ platformRole: role, features: { ai_assistant: true }, hasActiveBusiness: true }).enabled, true);
    }
  });
});

describe("screen context serialization and catalog", () => {
  test("compactScreenContext stays strictly within max character budget", () => {
    const huge: ScreenContextSnapshot = {
      ...dashboardScreen,
      availableRoutes: Array.from({ length: 30 }, (_, i) => `/route-with-a-very-long-name-${i}`),
      visibleActions: Array.from({ length: 12 }, (_, i) => `action-name-${i}-for-testing`),
    };
    const compact = compactScreenContext(huge, 400);
    assert.ok(compact.length <= 400);
    assert.ok(compact.includes("business.dashboard"));
  });

  test("resolveScreenMeta and extractSelectedEntityFromPath recognize portal and console screens", () => {
    assert.equal(resolveScreenMeta("/dashboard").screenId, "business.dashboard");
    assert.equal(resolveScreenMeta("/console/features").screenId, "console.features");
    assert.equal(resolveScreenMeta("/console/businesses/fumifaster").screenId, "console.business_detail");
    assert.deepEqual(extractSelectedEntityFromPath("/console/businesses/fumifaster"), { kind: "business", id: "fumifaster" });
    const callId = "11111111-2222-3333-4444-555555555555";
    assert.deepEqual(extractSelectedEntityFromPath(`/calls/${callId}`), { kind: "call", id: callId });
  });
});

describe("role-filtered tool exposure and low-token config", () => {
  test("business viewer gets no write proposals and no platform admin resources", () => {
    const viewerMembership = { tenantId: "fumifaster", name: "Fumifaster", role: "viewer" as const, permissions: [...BUSINESS_ROLE_PERMISSIONS.viewer] };
    const viewer = makeUser({
      memberships: [viewerMembership],
      active: viewerMembership,
      features: { ai_assistant: true, follow_ups: true },
    });
    const names = buildToolSpecs(viewer, dashboardScreen).map((t) => t.function.name);
    assert.ok(!names.some((n) => n.startsWith("propose_")), "viewer must not receive write proposal tools");
    const dataTool = buildToolSpecs(viewer, dashboardScreen).find((t) => t.function.name === "get_screen_data");
    const resources = ((dataTool?.function.parameters.properties as { resource: { enum: string[] } }).resource.enum) ?? [];
    assert.ok(!resources.includes("businesses"));
    assert.ok(!resources.includes("features"));
    assert.ok(!resources.includes("health"));
  });

  test("business owner gets safe business proposals but never platform feature toggles", () => {
    const bizOwner = makeUser({ features: { ai_assistant: true, follow_ups: true } });
    const names = buildToolSpecs(bizOwner, dashboardScreen).map((t) => t.function.name);
    assert.ok(names.includes("propose_dashboard_layout"));
    assert.ok(names.includes("propose_add_faq_draft"));
    assert.ok(names.includes("propose_update_follow_up"));
    assert.ok(!names.includes("propose_toggle_feature"));
  });

  test("platform_owner receives admin resources and feature toggle proposal tool", () => {
    const owner = makeUser({
      isPlatformAdmin: true,
      platformRole: "platform_owner",
      platformPermissions: [...PLATFORM_ROLE_PERMISSIONS.platform_owner],
      active: null,
      features: {},
    });
    const consoleScreen: ScreenContextSnapshot = {
      pathname: "/console/features",
      surface: "console",
      screenId: "console.features",
      title: "Console · Features",
      layout: "catalog-table",
      sections: ["feature_catalog_table"],
    };
    const names = buildToolSpecs(owner, consoleScreen).map((t) => t.function.name);
    assert.ok(names.includes("propose_toggle_feature"));
    assert.ok(names.includes("get_screen_data"));
  });

  test("assistantConfigFromEnv defaults to gpt-4.1-nano and falls back to local without API key", () => {
    const noKey = assistantConfigFromEnv({});
    assert.equal(noKey.provider, "local");
    assert.equal(noKey.model, "gpt-4.1-nano");
    assert.equal(noKey.maxOutputTokens, 380);

    const withKey = assistantConfigFromEnv({ OPENAI_API_KEY: "sk-test" });
    assert.equal(withKey.provider, "openai");
    assert.equal(withKey.model, "gpt-4.1-nano");

    const forcedLocal = assistantConfigFromEnv({ OPENAI_API_KEY: "sk-test", ASSISTANT_PROVIDER: "local" });
    assert.equal(forcedLocal.provider, "local");
  });

  test("buildCompactSystemPrompt stays small and embeds screen layout JSON", () => {
    const bizOwner = makeUser({ features: { ai_assistant: true } });
    const prompt = buildCompactSystemPrompt(bizOwner, dashboardScreen, "es-MX");
    assert.ok(prompt.length < MAX_SCREEN_CONTEXT_CHARS + 900);
    assert.ok(prompt.includes("configurable-widget-grid"));
    assert.ok(prompt.includes("Mexican Spanish"));
  });
});

describe("zero-token local assistant turn execution", () => {
  test("rejects client user when ai_assistant feature is off", async () => {
    const prev = process.env.ASSISTANT_PROVIDER;
    process.env.ASSISTANT_PROVIDER = "local";
    try {
      const client = makeUser({ features: { ai_assistant: false } });
      await assert.rejects(
        () => runAssistantTurn({ me: client, messages: [{ role: "user", content: "What is on this screen?" }], screen: dashboardScreen, locale: "en-US" }),
        /not enabled/i,
      );
    } finally {
      if (prev === undefined) delete process.env.ASSISTANT_PROVIDER;
      else process.env.ASSISTANT_PROVIDER = prev;
    }
  });

  test("explains screen layout and proposes confirmation-gated dashboard preset change with 0 tokens", async () => {
    const prev = process.env.ASSISTANT_PROVIDER;
    process.env.ASSISTANT_PROVIDER = "local";
    try {
      const client = makeUser({ features: { ai_assistant: true } });
      const res = await runAssistantTurn({
        me: client,
        messages: [{ role: "user", content: "Switch dashboard layout to hotel preset" }],
        screen: dashboardScreen,
        locale: "en-US",
      });
      assert.equal(res.usage.provider, "local");
      assert.equal(res.usage.totalTokens, 0);
      assert.equal(res.proposals.length, 1);
      assert.equal(res.proposals[0]!.kind, "update_dashboard_layout");
      if (res.proposals[0]!.kind === "update_dashboard_layout") {
        assert.equal(res.proposals[0]!.payload.preset, "hotel");
      }
    } finally {
      if (prev === undefined) delete process.env.ASSISTANT_PROVIDER;
      else process.env.ASSISTANT_PROVIDER = prev;
    }
  });
});
