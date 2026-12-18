// Portal-specific action proposal schemas and access wrapper on top of `@vap/agent-ui`.
import {
  AGENT_UI_PROTOCOL_VERSION,
  MAX_SCREEN_CONTEXT_CHARS,
  assistantMessageSchema,
  compactScreenContext,
  resolveStandardAssistantAccess,
  screenContextSchema,
  type AgentTurnReply,
  type AssistantAccessState,
  type AssistantChatMessage,
  type AssistantSurface,
  type AssistantTurnUsage,
  type AssistantUiCommand,
  type ScreenContextSnapshot,
} from "@vap/agent-ui";
import { DASHBOARD_PRESETS, DASHBOARD_WIDGET_KEYS } from "@vap/context";
import { z } from "zod";
import type { PlatformRole } from "./access";

export {
  AGENT_UI_PROTOCOL_VERSION,
  MAX_SCREEN_CONTEXT_CHARS,
  assistantMessageSchema,
  compactScreenContext,
  screenContextSchema,
  type AssistantAccessState,
  type AssistantChatMessage,
  type AssistantSurface,
  type AssistantTurnUsage,
  type AssistantUiCommand,
  type ScreenContextSnapshot,
};

export const dashboardHighlightSchema = z.object({
  label: z.string().trim().min(1).max(80),
  detail: z.string().trim().min(1).max(220),
});

export const assistantActionProposalSchema = z.discriminatedUnion("kind", [
  z.object({
    id: z.string().max(80),
    kind: z.literal("update_dashboard_layout"),
    title: z.string().max(120),
    summary: z.string().max(320),
    payload: z.object({
      preset: z.enum(DASHBOARD_PRESETS).optional(),
      widgets: z.array(z.enum(DASHBOARD_WIDGET_KEYS)).min(1).max(12).optional(),
      focusTitle: z.string().trim().max(120).optional(),
      focusItems: z.array(dashboardHighlightSchema).max(6).optional(),
    }),
  }),
  z.object({
    id: z.string().max(80),
    kind: z.literal("add_faq_draft"),
    title: z.string().max(120),
    summary: z.string().max(320),
    payload: z.object({
      question: z.string().trim().min(2).max(240),
      answer: z.string().trim().min(2).max(1200),
      note: z.string().trim().max(180).optional(),
    }),
  }),
  z.object({
    id: z.string().max(80),
    kind: z.literal("update_follow_up"),
    title: z.string().max(120),
    summary: z.string().max(320),
    payload: z.object({
      callId: z.string().uuid(),
      status: z.enum(["to_call_back", "in_progress", "done"]).optional(),
      note: z.string().trim().max(500).optional(),
    }),
  }),
  z.object({
    id: z.string().max(80),
    kind: z.literal("toggle_tenant_feature"),
    title: z.string().max(120),
    summary: z.string().max(320),
    payload: z.object({
      tenantId: z.string().min(1).max(120),
      tenantName: z.string().max(120).optional(),
      featureKey: z.string().min(1).max(80),
      enabled: z.boolean(),
      reason: z.string().trim().min(1).max(200),
    }),
  }),
]);

export type AssistantActionProposal = z.infer<typeof assistantActionProposalSchema>;
export type AssistantReply = AgentTurnReply<AssistantActionProposal>;

/** Portal binding of the standard access rule: platform_owner default-on, client businesses opt-in. */
export function resolveAssistantAccess(input: {
  platformRole: PlatformRole | null;
  features: Record<string, boolean>;
  hasActiveBusiness: boolean;
}): AssistantAccessState {
  return resolveStandardAssistantAccess({
    isPlatformOwner: input.platformRole === "platform_owner",
    hasActiveTenant: input.hasActiveBusiness,
    tenantFeatureEnabled: Boolean(input.features.ai_assistant),
  });
}
