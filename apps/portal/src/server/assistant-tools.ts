// Role-filtered, token-bounded read tools and confirmation-gated action executors
// for the agent-first portal assistant.
import { randomUUID } from "node:crypto";
import { trimToolJson, type AgentTurnCollector, type OpenAiToolSpec } from "@vap/agent-ui";
import { DASHBOARD_WIDGET_KEYS, PRESET_WIDGETS, resolveDashboardConfig, type BusinessProfile, type DashboardConfig, type DashboardPreset, type DashboardWidgetKey } from "@vap/context";
import { setTenantFeature, usageSummary, type FeatureKey } from "@vap/db";
import {
  assistantActionProposalSchema,
  resolveAssistantAccess,
  type AssistantActionProposal,
  type AssistantUiCommand,
  type ScreenContextSnapshot,
} from "../lib/assistant-types";
import { allTenants, audit, health, overview } from "./admin";
import { listCalls } from "./calls";
import { featureCatalog } from "./console";
import { listTopics, listVersions, saveDraft } from "./context";
import { loadDashboard, saveDashboard } from "./dashboard";
import { pool } from "./db";
import { listConsoleDocs, listHelpDocs } from "./docs";
import { listFollowUps, updateFollowUp } from "./follow-ups";
import { can, canPlatform, featureOn, type PortalUser } from "./session";

export type { OpenAiToolSpec };
export type ToolRunState = AgentTurnCollector<AssistantActionProposal>;

function trimJson(value: unknown, maxChars = 1100): string {
  return trimToolJson(value, maxChars);
}

/** Return ONLY the tool definitions this user is authorized to invoke on the current surface. */
export function buildToolSpecs(me: PortalUser, screen: ScreenContextSnapshot): OpenAiToolSpec[] {
  const tools: OpenAiToolSpec[] = [];
  const isOwner = me.platformRole === "platform_owner";
  const hasBiz = Boolean(me.active);

  // 1. Read live compact data on demand (avoids stuffing DB rows into the prompt).
  const allowedResources: string[] = [];
  if (hasBiz) {
    if (can(me, "calls:read")) allowedResources.push("dashboard", "calls");
    if (featureOn(me, "follow_ups") && (can(me, "follow_ups:read") || can(me, "follow_ups:read_assigned"))) allowedResources.push("follow_ups");
    if (can(me, "context:read")) allowedResources.push("knowledge");
    if (can(me, "insights:read")) allowedResources.push("usage");
  }
  if (isOwner) {
    allowedResources.push("businesses", "features", "health");
  }

  if (allowedResources.length) {
    tools.push({
      type: "function",
      function: {
        name: "get_screen_data",
        description: "Fetch compact live data for a portal or console resource.",
        parameters: {
          type: "object",
          properties: {
            resource: { type: "string", enum: allowedResources },
          },
          required: ["resource"],
          additionalProperties: false,
        },
      },
    });
  }

  // 2. Search role-scoped docs (Help Center for clients, full Docs Hub for platform owner).
  tools.push({
    type: "function",
    function: {
      name: "search_docs",
      description: "Search allowed documentation and help guides by short keyword query.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "1-4 keywords" },
        },
        required: ["query"],
        additionalProperties: false,
      },
    },
  });

  // 3. Navigate the user to an allowed screen.
  const routes = screen.availableRoutes?.length ? screen.availableRoutes : [];
  if (routes.length || isOwner) {
    tools.push({
      type: "function",
      function: {
        name: "navigate_to",
        description: "Offer a one-click navigation button to an allowed portal or console route.",
        parameters: {
          type: "object",
          properties: {
            to: { type: "string", description: "Route path such as /dashboard, /calls, /follow-ups, /context, /console/features" },
            label: { type: "string", description: "Short button label" },
          },
          required: ["to", "label"],
          additionalProperties: false,
        },
      },
    });
  }

  // 4. Confirmation-gated UI/data write proposals (never auto-applied).
  if (hasBiz && can(me, "settings:edit")) {
    tools.push({
      type: "function",
      function: {
        name: "propose_dashboard_layout",
        description: "Propose a Dashboard preset, widget order, or focus highlights change (user must confirm).",
        parameters: {
          type: "object",
          properties: {
            preset: { type: "string", enum: ["default", "hotel", "service", "custom"] },
            widgets: { type: "array", items: { type: "string", enum: [...DASHBOARD_WIDGET_KEYS] } },
            focusTitle: { type: "string" },
            summary: { type: "string", description: "Short explanation of the layout change" },
          },
          required: ["summary"],
          additionalProperties: false,
        },
      },
    });
  }

  if (hasBiz && can(me, "context:edit")) {
    tools.push({
      type: "function",
      function: {
        name: "propose_add_faq_draft",
        description: "Propose adding an FAQ to the business Knowledge draft (never publishes automatically; user must confirm).",
        parameters: {
          type: "object",
          properties: {
            question: { type: "string" },
            answer: { type: "string" },
            note: { type: "string" },
          },
          required: ["question", "answer"],
          additionalProperties: false,
        },
      },
    });
  }

  if (hasBiz && featureOn(me, "follow_ups") && can(me, "follow_ups:write")) {
    tools.push({
      type: "function",
      function: {
        name: "propose_update_follow_up",
        description: "Propose changing a follow-up status or note for a call (user must confirm).",
        parameters: {
          type: "object",
          properties: {
            callId: { type: "string" },
            status: { type: "string", enum: ["to_call_back", "in_progress", "done"] },
            note: { type: "string" },
          },
          required: ["callId"],
          additionalProperties: false,
        },
      },
    });
  }

  if (isOwner && canPlatform(me, "features:manage")) {
    tools.push({
      type: "function",
      function: {
        name: "propose_toggle_feature",
        description: "Propose turning a feature switch (e.g. ai_assistant, branding, scoring.ai_reviewer) on or off for a specific business (user must confirm).",
        parameters: {
          type: "object",
          properties: {
            tenantId: { type: "string", description: "Business tenant ID or exact slug/name" },
            featureKey: { type: "string" },
            enabled: { type: "boolean" },
            reason: { type: "string" },
          },
          required: ["tenantId", "featureKey", "enabled"],
          additionalProperties: false,
        },
      },
    });
  }

  return tools;
}

export async function runAssistantTool(
  me: PortalUser,
  screen: ScreenContextSnapshot,
  name: string,
  args: Record<string, unknown>,
  state: ToolRunState,
  locale: "en-US" | "es-MX",
): Promise<string> {
  if (!state.toolsUsed.includes(name)) state.toolsUsed.push(name);
  const isOwner = me.platformRole === "platform_owner";
  const tenantId = me.active?.tenantId ?? null;

  if (name === "get_screen_data") {
    const resource = String(args.resource ?? "");
    if (resource === "dashboard" && tenantId && can(me, "calls:read")) {
      const dash = await loadDashboard(tenantId, { permissions: me.active!.permissions, features: me.features, userEmail: me.email });
      if (!dash) return trimJson({ error: "No dashboard data" });
      return trimJson({
        business: dash.tenant.name,
        preset: dash.config.preset,
        widgets: dash.config.widgets,
        kpis: dash.kpis,
        agent: dash.agentStatus,
        usage: dash.usage,
      });
    }
    if (resource === "calls" && tenantId && can(me, "calls:read")) {
      const rows = await listCalls(tenantId, { view: "all" });
      const showScore = featureOn(me, "scoring");
      return trimJson({
        totalRecent: rows.length,
        recent: rows.slice(0, 6).map((r) => ({
          id: r.id,
          status: r.status,
          topic: r.topic,
          caller: r.callerMasked,
          followUp: r.followUp,
          score: showScore ? r.score : null,
          at: r.startedAt.toISOString().slice(0, 16),
        })),
      });
    }
    if (resource === "follow_ups" && tenantId && featureOn(me, "follow_ups") && (can(me, "follow_ups:read") || can(me, "follow_ups:read_assigned"))) {
      const onlyMine = !can(me, "follow_ups:read") ? me.email : undefined;
      const rows = await listFollowUps(tenantId, onlyMine);
      return trimJson({
        count: rows.length,
        items: rows.slice(0, 6).map((r) => ({
          id: r.id,
          status: r.status,
          topic: r.topic,
          caller: r.callerMasked,
          assignee: r.assignedTo,
          reason: r.reason,
        })),
      });
    }
    if (resource === "knowledge" && tenantId && can(me, "context:read")) {
      const [versions, topics] = await Promise.all([listVersions(tenantId), listTopics(tenantId)]);
      const pub = versions.find((v) => v.status === "published");
      const draft = versions.find((v) => v.status === "draft");
      const profile = (draft?.profile ?? pub?.profile ?? {}) as Partial<BusinessProfile>;
      const openTopics = topics.filter((t) => t.status === "new" || t.status === "reopened").slice(0, 5);
      return trimJson({
        publishedVersion: pub?.version ?? null,
        hasDraft: Boolean(draft),
        faqCount: Array.isArray(profile.faqs) ? profile.faqs.length : 0,
        language: profile.language ?? "es-MX",
        englishOnRequest: Boolean(profile.englishOnRequest),
        openTopics: openTopics.map((t) => ({ label: t.label, count: t.questions.length })),
      });
    }
    if (resource === "usage" && tenantId && can(me, "insights:read")) {
      const u = await usageSummary(pool, tenantId).catch(() => null);
      if (!u) return trimJson({ error: "No usage data" });
      return trimJson({
        usedMinutes: u.usedMinutes,
        includedMinutes: u.includedMinutes,
        extraMinutes: u.extraMinutes,
        extraLimit: u.extraLimit,
        periodEnd: u.periodEnd,
      });
    }
    if (resource === "businesses" && isOwner) {
      const rows = await overview();
      return trimJson({
        count: rows.length,
        businesses: rows.slice(0, 8).map((b) => ({
          id: b.id,
          name: b.name,
          live: b.live,
          callsToday: b.calls_today,
          openFollowUps: b.open_follow_ups,
          pubV: b.published_version,
          draft: b.has_draft,
          suspended: b.suspended,
        })),
      });
    }
    if (resource === "features" && isOwner) {
      const catalog = await featureCatalog();
      return trimJson({
        features: catalog.map((f) => ({
          key: f.key,
          name: f.name,
          stage: f.stage,
          defaultOn: f.default_enabled,
          killed: f.killed,
          onCount: `${f.on_count}/${f.businesses}`,
        })),
      });
    }
    if (resource === "health" && isOwner) {
      return trimJson(await health());
    }
    return trimJson({ error: "Not permitted or unavailable" });
  }

  if (name === "search_docs") {
    const q = String(args.query ?? "").trim().toLowerCase();
    const terms = q.split(/\s+/).filter((t) => t.length >= 2).slice(0, 5);
    const docs = isOwner ? listConsoleDocs(me.platformRole!, me.platformPermissions) : listHelpDocs(locale);
    const scored = docs
      .map((d) => {
        const hay = `${d.title} ${d.pathLabel} ${d.excerpt}`.toLowerCase();
        const hits = terms.reduce((n, term) => n + (hay.includes(term) ? 1 : 0), 0);
        return { doc: d, hits };
      })
      .filter((x) => (terms.length ? x.hits > 0 : true))
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 3);
    return trimJson({
      matches: scored.map(({ doc }) => ({
        id: doc.id,
        title: doc.title,
        lang: doc.language,
        excerpt: doc.excerpt.slice(0, 200),
        openAt: isOwner ? `/console/docs?doc=${encodeURIComponent(doc.id)}` : `/help?doc=${encodeURIComponent(doc.id)}`,
      })),
    });
  }

  if (name === "navigate_to") {
    const to = String(args.to ?? "").trim();
    const label = String(args.label ?? to).trim().slice(0, 60);
    if (!to.startsWith("/") || to.startsWith("//")) return trimJson({ error: "Invalid route" });
    if (to.startsWith("/console") && !isOwner) return trimJson({ error: "Console route not permitted" });
    const cmd: AssistantUiCommand = { type: "navigate", to, label };
    if (!state.commands.some((c) => c.to === to)) state.commands.push(cmd);
    return trimJson({ queued: true, to, label });
  }

  if (name === "propose_dashboard_layout") {
    if (!tenantId || !can(me, "settings:edit")) return trimJson({ error: "Permission settings:edit required" });
    const preset = typeof args.preset === "string" ? (args.preset as DashboardPreset) : undefined;
    const widgets = Array.isArray(args.widgets)
      ? (args.widgets.filter((w): w is DashboardWidgetKey => typeof w === "string" && (DASHBOARD_WIDGET_KEYS as readonly string[]).includes(w)) as DashboardWidgetKey[])
      : preset && preset !== "custom"
        ? [...PRESET_WIDGETS[preset]]
        : undefined;
    const focusTitle = typeof args.focusTitle === "string" ? args.focusTitle.trim().slice(0, 120) : undefined;
    const summary = String(args.summary ?? (locale === "es-MX" ? "Actualizar diseño del panel" : "Update dashboard layout")).slice(0, 300);
    const proposal: AssistantActionProposal = {
      id: randomUUID(),
      kind: "update_dashboard_layout",
      title: locale === "es-MX" ? "Actualizar diseño del panel" : "Update dashboard layout",
      summary,
      payload: {
        ...(preset ? { preset } : {}),
        ...(widgets?.length ? { widgets } : {}),
        ...(focusTitle ? { focusTitle } : {}),
      },
    };
    state.proposals.push(proposal);
    return trimJson({ proposed: true, requiresConfirmation: true, summary });
  }

  if (name === "propose_add_faq_draft") {
    if (!tenantId || !can(me, "context:edit")) return trimJson({ error: "Permission context:edit required" });
    const question = String(args.question ?? "").trim().slice(0, 240);
    const answer = String(args.answer ?? "").trim().slice(0, 1200);
    const note = typeof args.note === "string" ? args.note.trim().slice(0, 180) : undefined;
    if (question.length < 2 || answer.length < 2) return trimJson({ error: "Question and answer are required" });
    const proposal: AssistantActionProposal = {
      id: randomUUID(),
      kind: "add_faq_draft",
      title: locale === "es-MX" ? "Agregar FAQ al borrador" : "Add FAQ to Knowledge draft",
      summary: `${question} → ${answer.slice(0, 120)}`,
      payload: { question, answer, ...(note ? { note } : {}) },
    };
    state.proposals.push(proposal);
    return trimJson({ proposed: true, requiresConfirmation: true });
  }

  if (name === "propose_update_follow_up") {
    if (!tenantId || !featureOn(me, "follow_ups") || !can(me, "follow_ups:write")) return trimJson({ error: "Permission follow_ups:write required" });
    const callId = String(args.callId ?? "").trim();
    if (!/^[0-9a-f-]{36}$/i.test(callId)) return trimJson({ error: "Valid call UUID required" });
    const status = typeof args.status === "string" ? (args.status as "to_call_back" | "in_progress" | "done") : undefined;
    const note = typeof args.note === "string" ? args.note.trim().slice(0, 500) : undefined;
    const proposal: AssistantActionProposal = {
      id: randomUUID(),
      kind: "update_follow_up",
      title: locale === "es-MX" ? "Actualizar seguimiento" : "Update follow-up",
      summary: `${status ? `Status → ${status}` : ""}${status && note ? " · " : ""}${note ? `Note: ${note.slice(0, 100)}` : ""}`.trim() || callId,
      payload: { callId, ...(status ? { status } : {}), ...(note ? { note } : {}) },
    };
    state.proposals.push(proposal);
    return trimJson({ proposed: true, requiresConfirmation: true });
  }

  if (name === "propose_toggle_feature") {
    if (!isOwner || !canPlatform(me, "features:manage")) return trimJson({ error: "Platform owner features:manage required" });
    const rawTenant = String(args.tenantId ?? "").trim();
    const featureKey = String(args.featureKey ?? "").trim();
    const enabled = Boolean(args.enabled);
    const reason = String(args.reason ?? "Updated via AI assistant").trim().slice(0, 200);
    const tenants = await allTenants();
    const matched = tenants.find((t) => t.id === rawTenant || t.name.toLowerCase() === rawTenant.toLowerCase() || t.name.toLowerCase().includes(rawTenant.toLowerCase()));
    if (!matched) return trimJson({ error: `Business not found: ${rawTenant}`, available: tenants.map((t) => ({ id: t.id, name: t.name })).slice(0, 8) });
    const proposal: AssistantActionProposal = {
      id: randomUUID(),
      kind: "toggle_tenant_feature",
      title: locale === "es-MX" ? `${enabled ? "Activar" : "Desactivar"} ${featureKey}` : `${enabled ? "Enable" : "Disable"} ${featureKey}`,
      summary: `${matched.name} (${matched.id}): ${featureKey} → ${enabled ? "ON" : "OFF"} (${reason})`,
      payload: { tenantId: matched.id, tenantName: matched.name, featureKey, enabled, reason },
    };
    state.proposals.push(proposal);
    return trimJson({ proposed: true, requiresConfirmation: true, tenant: matched.name });
  }

  return trimJson({ error: `Unknown tool: ${name}` });
}

/** Execute a previously proposed action ONLY after explicit user confirmation in the UI. */
export async function executeConfirmedAction(
  me: PortalUser,
  rawProposal: AssistantActionProposal,
  locale: "en-US" | "es-MX",
): Promise<{ ok: true; message: string; invalidate: string[] }> {
  const access = resolveAssistantAccess({
    platformRole: me.platformRole,
    features: me.features,
    hasActiveBusiness: Boolean(me.active),
  });
  if (!access.enabled) throw new Error("Assistant is not enabled for this account");

  const proposal = assistantActionProposalSchema.parse(rawProposal);
  const tenantId = me.active?.tenantId ?? null;

  if (proposal.kind === "update_dashboard_layout") {
    if (!tenantId || !can(me, "settings:edit")) throw new Error("Not allowed to edit dashboard layout");
    const existing = await loadDashboard(tenantId, { permissions: me.active!.permissions, features: me.features, userEmail: me.email });
    const base: DashboardConfig = existing?.config ?? resolveDashboardConfig(null, null, tenantId);
    const nextPreset = proposal.payload.preset ?? base.preset;
    const nextWidgets =
      proposal.payload.widgets ??
      (proposal.payload.preset && proposal.payload.preset !== "custom" ? [...PRESET_WIDGETS[proposal.payload.preset]] : base.widgets);
    const merged: DashboardConfig = {
      ...base,
      preset: nextPreset,
      widgets: nextWidgets,
      ...(proposal.payload.focusTitle !== undefined ? { focusTitle: proposal.payload.focusTitle } : {}),
      ...(proposal.payload.focusItems !== undefined ? { focusItems: proposal.payload.focusItems } : {}),
    };
    await saveDashboard(tenantId, merged);
    return {
      ok: true,
      message: locale === "es-MX" ? "Diseño del panel actualizado." : "Dashboard layout updated.",
      invalidate: ["dashboard"],
    };
  }

  if (proposal.kind === "add_faq_draft") {
    if (!tenantId || !can(me, "context:edit")) throw new Error("Not allowed to edit Knowledge drafts");
    const versions = await listVersions(tenantId);
    const base = (versions.find((v) => v.status === "draft") ?? versions.find((v) => v.status === "published"))?.profile as BusinessProfile | undefined;
    if (!base) throw new Error("Business profile not initialized yet");
    const faqs = Array.isArray(base.faqs) ? [...base.faqs] : [];
    const idx = faqs.findIndex((f) => f.question.trim().toLowerCase() === proposal.payload.question.trim().toLowerCase());
    if (idx >= 0) {
      faqs[idx] = { question: proposal.payload.question, answer: proposal.payload.answer };
    } else {
      faqs.push({ question: proposal.payload.question, answer: proposal.payload.answer });
    }
    await saveDraft(tenantId, { ...base, faqs }, me.email, proposal.payload.note ?? "Added via AI assistant");
    return {
      ok: true,
      message: locale === "es-MX" ? "FAQ guardado en el borrador de Conocimiento (sin publicar todavía)." : "FAQ saved to your Knowledge draft (not published yet).",
      invalidate: ["context"],
    };
  }

  if (proposal.kind === "update_follow_up") {
    if (!tenantId || !featureOn(me, "follow_ups") || !can(me, "follow_ups:write")) throw new Error("Not allowed to update follow-ups");
    const partnerEmail = me.platformRole === "partner" ? me.email : undefined;
    await updateFollowUp(tenantId, proposal.payload.callId, { status: proposal.payload.status, note: proposal.payload.note }, partnerEmail);
    return {
      ok: true,
      message: locale === "es-MX" ? "Seguimiento actualizado." : "Follow-up updated.",
      invalidate: ["follow-ups", "dashboard", "calls"],
    };
  }

  if (proposal.kind === "toggle_tenant_feature") {
    if (me.platformRole !== "platform_owner" || !canPlatform(me, "features:manage")) {
      throw new Error("Only the platform owner can toggle business features");
    }
    await setTenantFeature(pool, {
      tenantId: proposal.payload.tenantId,
      key: proposal.payload.featureKey as FeatureKey,
      enabled: proposal.payload.enabled,
      reason: proposal.payload.reason,
      by: me.email,
    });
    await audit(me.email, `feature:${proposal.payload.featureKey}=${proposal.payload.enabled ? "on" : "off"}`, proposal.payload.tenantId);
    return {
      ok: true,
      message:
        locale === "es-MX"
          ? `Función ${proposal.payload.featureKey} ${proposal.payload.enabled ? "activada" : "desactivada"} para ${proposal.payload.tenantName ?? proposal.payload.tenantId}.`
          : `Feature ${proposal.payload.featureKey} turned ${proposal.payload.enabled ? "ON" : "OFF"} for ${proposal.payload.tenantName ?? proposal.payload.tenantId}.`,
      invalidate: ["console", "shell"],
    };
  }

  throw new Error("Unsupported action proposal");
}
