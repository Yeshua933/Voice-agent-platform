// Standard Agent-First UI Protocol v1.0
// App-agnostic contracts for compact screen/layout context, confirmation-gated actions,
// UI commands, and default-off client / default-on owner access policies.
import { z } from "zod";

export const AGENT_UI_PROTOCOL_VERSION = "1.0" as const;
export const MAX_SCREEN_CONTEXT_CHARS = 1800;

export type AssistantSurface = "console" | "business";

export const screenContextSchema = z.object({
  protocol: z.literal(AGENT_UI_PROTOCOL_VERSION).optional(),
  pathname: z.string().max(240),
  surface: z.enum(["console", "business"]),
  screenId: z.string().max(80),
  title: z.string().max(120),
  layout: z.string().max(80),
  sections: z.array(z.string().max(64)).max(14).default([]),
  visibleWidgets: z.array(z.string().max(48)).max(12).optional(),
  preset: z.string().max(40).optional(),
  activeFilters: z.record(z.string().max(40), z.union([z.string().max(120), z.number(), z.boolean(), z.null()])).optional(),
  selectedEntity: z
    .object({
      kind: z.string().max(40),
      id: z.string().max(120),
      label: z.string().max(120).optional(),
    })
    .nullable()
    .optional(),
  summary: z.record(z.string().max(40), z.union([z.string().max(120), z.number(), z.boolean(), z.null()])).optional(),
  visibleActions: z.array(z.string().max(64)).max(12).optional(),
  availableRoutes: z.array(z.string().max(80)).max(30).optional(),
});

export type ScreenContextSnapshot = z.infer<typeof screenContextSchema>;

export const assistantMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(1200),
});
export type AssistantChatMessage = z.infer<typeof assistantMessageSchema>;

export interface AssistantUiCommand {
  type: "navigate";
  to: string;
  label: string;
}

export interface ActionProposalBase<TKind extends string = string, TPayload = Record<string, unknown>> {
  id: string;
  kind: TKind;
  title: string;
  summary: string;
  payload: TPayload;
}

export interface AssistantTurnUsage {
  provider: "openai" | "local";
  model: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  dailyRemaining: number;
}

export interface AgentTurnReply<TProposal extends ActionProposalBase = ActionProposalBase> {
  reply: string;
  commands: AssistantUiCommand[];
  proposals: TProposal[];
  toolsUsed: string[];
  usage: AssistantTurnUsage;
}

export interface OpenAiToolSpec {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface AssistantAccessState {
  enabled: boolean;
  scope: "platform" | "business";
}

/**
 * Standard multi-tenant access rule for agent-first apps:
 * - Platform owners have the assistant enabled by default everywhere.
 * - Client tenants are OFF by default until explicitly opted in via a per-tenant feature switch.
 */
export function resolveStandardAssistantAccess(input: {
  isPlatformOwner: boolean;
  hasActiveTenant: boolean;
  tenantFeatureEnabled: boolean;
}): AssistantAccessState {
  if (input.isPlatformOwner) {
    return { enabled: true, scope: "platform" };
  }
  if (input.hasActiveTenant && input.tenantFeatureEnabled) {
    return { enabled: true, scope: "business" };
  }
  return { enabled: false, scope: "business" };
}

/**
 * Serialize a screen snapshot into a compact JSON string strictly bounded in size
 * so every turn stays within a tiny input-token footprint without raw DOM scraping.
 */
export function compactScreenContext(snapshot: ScreenContextSnapshot, maxChars = MAX_SCREEN_CONTEXT_CHARS): string {
  const clean: Record<string, unknown> = {
    v: AGENT_UI_PROTOCOL_VERSION,
    path: snapshot.pathname,
    surface: snapshot.surface,
    screen: snapshot.screenId,
    title: snapshot.title,
    layout: snapshot.layout,
  };
  if (snapshot.sections.length) clean.sections = snapshot.sections.slice(0, 12);
  if (snapshot.preset) clean.preset = snapshot.preset;
  if (snapshot.visibleWidgets?.length) clean.widgets = snapshot.visibleWidgets.slice(0, 10);
  if (snapshot.selectedEntity) clean.selected = snapshot.selectedEntity;
  if (snapshot.activeFilters && Object.keys(snapshot.activeFilters).length) clean.filters = snapshot.activeFilters;
  if (snapshot.summary && Object.keys(snapshot.summary).length) clean.summary = snapshot.summary;
  if (snapshot.visibleActions?.length) clean.actions = snapshot.visibleActions.slice(0, 10);
  if (snapshot.availableRoutes?.length) clean.routes = snapshot.availableRoutes.slice(0, 24);

  let json = JSON.stringify(clean);
  if (json.length <= maxChars) return json;

  // Progressively shed lower-priority fields to keep valid JSON within budget.
  delete clean.routes;
  json = JSON.stringify(clean);
  if (json.length <= maxChars) return json;

  delete clean.actions;
  json = JSON.stringify(clean);
  if (json.length <= maxChars) return json;

  delete clean.filters;
  json = JSON.stringify(clean);
  if (json.length <= maxChars) return json;

  return json.slice(0, maxChars - 3) + "...";
}

/** Bound tool JSON outputs so a single tool call can never blow up prompt tokens. */
export function trimToolJson(value: unknown, maxChars = 1100): string {
  const raw = JSON.stringify(value);
  return raw.length <= maxChars ? raw : raw.slice(0, maxChars - 3) + "...";
}
