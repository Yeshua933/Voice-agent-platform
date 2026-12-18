// Portal binding for the reusable `@vap/agent-ui` low-token agent engine.
// Wires Voice Agent Platform RBAC, screen-context rules, and zero-token local fallback.
import {
  agentConfigFromEnv,
  buildStandardSystemPrompt,
  defaultBudgetStore,
  runAgentTurn,
  type AgentRuntimeConfig,
} from "@vap/agent-ui";
import {
  resolveAssistantAccess,
  type AssistantActionProposal,
  type AssistantChatMessage,
  type AssistantReply,
  type ScreenContextSnapshot,
} from "../lib/assistant-types";
import { buildToolSpecs, runAssistantTool, type ToolRunState } from "./assistant-tools";
import type { PortalUser } from "./session";

export type AssistantRuntimeConfig = AgentRuntimeConfig;

export function assistantConfigFromEnv(env: NodeJS.ProcessEnv = process.env): AssistantRuntimeConfig {
  return agentConfigFromEnv(env);
}

export function dailyTokensRemaining(scopeKey: string, cap: number): number {
  return defaultBudgetStore.remaining(scopeKey, cap);
}

export function buildCompactSystemPrompt(me: PortalUser, screen: ScreenContextSnapshot, locale: "en-US" | "es-MX"): string {
  return buildStandardSystemPrompt({
    appName: "Voice Agent Platform",
    languageLabel: locale === "es-MX" ? "Mexican Spanish (es-MX)" : "English",
    roleLabel: me.platformRole === "platform_owner" ? "platform_owner" : me.active?.role ?? "viewer",
    scopeLabel: me.active ? `${me.active.name} (${me.active.tenantId})` : "platform console",
    screen,
    extraRules: ["- Never expose platform USD costs or internal docs to business/client roles."],
  });
}

/** Deterministic zero-token local copilot used in tests, offline dev, or when daily cap is hit. */
async function runLocalAssistant(
  me: PortalUser,
  screen: ScreenContextSnapshot,
  userMessage: string,
  locale: "en-US" | "es-MX",
  state: ToolRunState,
  dailyRemaining: number,
): Promise<AssistantReply> {
  const q = userMessage.toLowerCase();
  const es = locale === "es-MX";
  const isOwner = me.platformRole === "platform_owner";
  const parts: string[] = [];

  if ((q.includes("dashboard") || q.includes("panel") || q.includes("layout") || q.includes("formato") || q.includes("widget")) && (q.includes("hotel") || q.includes("service") || q.includes("servicio") || q.includes("default") || q.includes("estándar") || q.includes("hide") || q.includes("ocult"))) {
    const preset = q.includes("hotel") ? "hotel" : q.includes("service") || q.includes("servicio") ? "service" : q.includes("default") || q.includes("estándar") ? "default" : undefined;
    if (preset) {
      await runAssistantTool(
        me,
        screen,
        "propose_dashboard_layout",
        {
          preset,
          summary: es ? `Cambiar el diseño del panel al formato "${preset}".` : `Switch dashboard layout to the "${preset}" preset.`,
        },
        state,
        locale,
      );
      parts.push(es ? `Preparé un cambio de diseño del panel al formato **${preset}**. Confírmalo abajo para aplicarlo.` : `I prepared a dashboard layout change to the **${preset}** preset. Confirm below to apply it.`);
    }
  }

  if (isOwner && (q.includes("enable") || q.includes("disable") || q.includes("activar") || q.includes("desactivar")) && (q.includes("assistant") || q.includes("asistente") || q.includes("branding") || q.includes("ai_reviewer"))) {
    const enabled = !(q.includes("disable") || q.includes("desactivar") || q.includes("off"));
    const featureKey = q.includes("branding") ? "branding" : q.includes("ai_reviewer") ? "scoring.ai_reviewer" : "ai_assistant";
    const target = screen.selectedEntity?.kind === "business" ? screen.selectedEntity.id : me.active?.tenantId ?? (q.includes("brisa") ? "brisa-nopal-demo" : q.includes("fumifaster") ? "fumifaster" : "");
    if (target) {
      await runAssistantTool(
        me,
        screen,
        "propose_toggle_feature",
        { tenantId: target, featureKey, enabled, reason: "Requested via owner assistant" },
        state,
        locale,
      );
      parts.push(
        es
          ? `Preparé el cambio de \`${featureKey}\` a **${enabled ? "ON" : "OFF"}** para el negocio seleccionado. Confírmalo abajo.`
          : `I prepared toggling \`${featureKey}\` **${enabled ? "ON" : "OFF"}** for the selected business. Confirm below to apply.`,
      );
    } else {
      await runAssistantTool(me, screen, "navigate_to", { to: "/console/features", label: es ? "Abrir Funciones" : "Open Features" }, state, locale);
      parts.push(es ? "Indica el nombre del negocio o ábrelo en **Consola → Funciones** para activar la función." : "Specify a business name or open **Console → Features** to toggle that feature per business.");
    }
  }

  const navMap: Array<{ match: RegExp; to: string; en: string; es: string; consoleOnly?: boolean }> = [
    { match: /\b(dashboard|inicio|panel)\b/, to: "/dashboard", en: "Open Dashboard", es: "Abrir Inicio" },
    { match: /\b(calls|llamadas)\b/, to: "/calls", en: "Open Calls", es: "Abrir Llamadas" },
    { match: /\b(follow[- ]?ups?|seguimientos?|callbacks?)\b/, to: "/follow-ups", en: "Open Follow-ups", es: "Abrir Seguimientos" },
    { match: /\b(knowledge|conocimiento|faqs?|questions|preguntas)\b/, to: "/context", en: "Open Knowledge", es: "Abrir Conocimiento" },
    { match: /\b(usage|uso|minutes|minutos)\b/, to: "/usage", en: "Open Usage", es: "Abrir Uso" },
    { match: /\b(billing|facturación|plan)\b/, to: "/settings/billing", en: "Open Billing", es: "Abrir Facturación" },
    { match: /\b(features|funciones|switches|flags)\b/, to: "/console/features", en: "Open Features", es: "Abrir Funciones", consoleOnly: true },
    { match: /\b(health|salud)\b/, to: "/console/health", en: "Open System Health", es: "Abrir Salud", consoleOnly: true },
    { match: /\b(docs|documentación|guides|guías)\b/, to: isOwner ? "/console/docs" : "/help", en: isOwner ? "Open Docs Hub" : "Open Help Center", es: isOwner ? "Abrir Documentación" : "Abrir Ayuda" },
  ];

  if (/\b(go to|open|take me|show me|ir a|abrir|llévame|muestra)\b/.test(q)) {
    for (const item of navMap) {
      if (item.consoleOnly && !isOwner) continue;
      if (item.match.test(q) && item.to !== screen.pathname) {
        await runAssistantTool(me, screen, "navigate_to", { to: item.to, label: es ? item.es : item.en }, state, locale);
        break;
      }
    }
  }

  if (!parts.length) {
    if (/\b(health|salud|status|estado)\b/.test(q) && isOwner) {
      const h = JSON.parse(await runAssistantTool(me, screen, "get_screen_data", { resource: "health" }, state, locale)) as Record<string, unknown>;
      parts.push(
        es
          ? `Salud actual: agente **${String(h.agent ?? "unknown")}**, trabajos en cola: ${String(h.queued ?? 0)}, fallidos: ${String(h.failed ?? 0)}, errores 24h: ${String(h.errors_24h ?? 0)}.`
          : `Current health: agent **${String(h.agent ?? "unknown")}**, queued jobs: ${String(h.queued ?? 0)}, failed: ${String(h.failed ?? 0)}, 24h errors: ${String(h.errors_24h ?? 0)}.`,
      );
    } else if (/\b(doc|deploy|despliegue|fumifaster|guía|help|guide|privacidad|privacy)\b/.test(q)) {
      const res = JSON.parse(await runAssistantTool(me, screen, "search_docs", { query: userMessage.slice(0, 60) }, state, locale)) as {
        matches?: Array<{ title: string; excerpt: string; openAt: string }>;
      };
      if (res.matches?.length) {
        parts.push(
          (es ? "Encontré estas guías relevantes:\n" : "I found these relevant docs:\n") +
            res.matches.map((m) => `- **${m.title}**: ${m.excerpt}`).join("\n"),
        );
        await runAssistantTool(me, screen, "navigate_to", { to: res.matches[0]!.openAt, label: res.matches[0]!.title.slice(0, 42) }, state, locale);
      }
    }
  }

  if (!parts.length) {
    const widgetLine = screen.visibleWidgets?.length
      ? es
        ? `Widgets visibles (${screen.preset ?? "custom"}): ${screen.visibleWidgets.join(", ")}.`
        : `Visible widgets (${screen.preset ?? "custom"}): ${screen.visibleWidgets.join(", ")}.`
      : es
        ? `Secciones: ${screen.sections.slice(0, 6).join(", ")}.`
        : `Sections: ${screen.sections.slice(0, 6).join(", ")}.`;

    const summaryEntries = screen.summary ? Object.entries(screen.summary).map(([k, v]) => `${k}: ${String(v)}`).join(" · ") : "";
    parts.push(
      es
        ? `Estás en **${screen.title}** (\`${screen.pathname}\`, diseño \`${screen.layout}\`). ${widgetLine}${summaryEntries ? `\nResumen actual: ${summaryEntries}.` : ""}`
        : `You are on **${screen.title}** (\`${screen.pathname}\`, layout \`${screen.layout}\`). ${widgetLine}${summaryEntries ? `\nLive summary: ${summaryEntries}.` : ""}`,
    );
    if (state.commands.length) {
      parts.push(es ? "Usa el botón de navegación de abajo para abrir esa pantalla." : "Use the navigation button below to jump straight there.");
    }
  }

  return {
    reply: parts.join("\n\n"),
    commands: state.commands,
    proposals: state.proposals,
    toolsUsed: state.toolsUsed,
    usage: {
      provider: "local",
      model: "local-copilot",
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      dailyRemaining,
    },
  };
}

export async function runAssistantTurn(input: {
  me: PortalUser;
  messages: AssistantChatMessage[];
  screen: ScreenContextSnapshot;
  locale: "en-US" | "es-MX";
}): Promise<AssistantReply> {
  const { me, screen, locale } = input;
  const access = resolveAssistantAccess({
    platformRole: me.platformRole,
    features: me.features,
    hasActiveBusiness: Boolean(me.active),
  });
  if (!access.enabled) {
    throw new Error("AI assistant is not enabled for this account");
  }

  const cfg = assistantConfigFromEnv();
  const scopeKey = access.scope === "platform" ? `platform:${me.email}` : `tenant:${me.active!.tenantId}`;

  return runAgentTurn<AssistantActionProposal>({
    config: cfg,
    budgetStore: defaultBudgetStore,
    scopeKey,
    systemPrompt: buildCompactSystemPrompt(me, screen, locale),
    messages: input.messages,
    tools: buildToolSpecs(me, screen),
    executeTool: (name, args, collector) => runAssistantTool(me, screen, name, args, collector, locale),
    emptyFallbackText: locale === "es-MX" ? "Listo." : "Done.",
    fallback: async (userMsg, collector, dailyRemaining, reason, errMessage) => {
      const local = await runLocalAssistant(me, screen, userMsg, locale, collector, dailyRemaining);
      if (reason === "cap_reached") {
        local.reply =
          (locale === "es-MX" ? "_Límite diario de tokens alcanzado; usando modo local sin costo._\n\n" : "_Daily token cap reached; using zero-token local mode._\n\n") +
          local.reply;
      } else if (reason === "upstream_error") {
        local.reply =
          (locale === "es-MX"
            ? `_El modelo remoto no respondió (${errMessage ?? "error"}); respondí en modo local sin tokens._\n\n`
            : `_Remote model unavailable (${errMessage ?? "error"}); answered in zero-token local mode._\n\n`) +
          local.reply;
      }
      return local;
    },
  });
}
