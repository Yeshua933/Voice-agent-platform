// Static UI layout catalog for every portal and admin console screen.
// Gives the agent-first assistant instant structural awareness without scraping raw HTML.
import type { AssistantSurface, ScreenContextSnapshot } from "./assistant-types";

export interface ScreenDefinition {
  screenId: string;
  match: string;
  surface: AssistantSurface;
  title: { en: string; es: string };
  layout: string;
  sections: string[];
  capabilities: string[];
  quickPrompts: { en: string[]; es: string[] };
}

export const SCREEN_CATALOG: readonly ScreenDefinition[] = [
  {
    screenId: "business.dashboard",
    match: "/dashboard",
    surface: "business",
    title: { en: "Dashboard", es: "Inicio" },
    layout: "configurable-widget-grid",
    sections: ["onboarding", "kpis", "highlights", "recent_calls", "follow_ups", "caller_questions", "usage", "agent_status"],
    capabilities: ["reorder-widgets", "switch-preset", "edit-highlights", "inspect-kpis"],
    quickPrompts: {
      en: ["Explain what's on this screen", "Switch dashboard to hotel layout", "What needs attention today?"],
      es: ["Explica qué hay en esta pantalla", "Cambia el panel al formato de hotel", "¿Qué requiere atención hoy?"],
    },
  },
  {
    screenId: "business.call_detail",
    match: "/calls/",
    surface: "business",
    title: { en: "Call detail", es: "Detalle de llamada" },
    layout: "split-transcript-and-meta",
    sections: ["call_header", "transcript", "score_breakdown", "follow_up_controls", "tool_calls"],
    capabilities: ["read-transcript", "rate-score", "update-follow-up"],
    quickPrompts: {
      en: ["Summarize this call", "Mark follow-up as done", "Draft an FAQ for any unanswered question"],
      es: ["Resume esta llamada", "Marca el seguimiento como hecho", "Crea un borrador de FAQ para lo que faltó"],
    },
  },
  {
    screenId: "business.calls",
    match: "/calls",
    surface: "business",
    title: { en: "Calls", es: "Llamadas" },
    layout: "filterable-table-inbox",
    sections: ["view_tabs", "search_and_date_filters", "calls_table"],
    capabilities: ["filter-calls", "inspect-recent-calls", "open-call-detail"],
    quickPrompts: {
      en: ["Show recent calls summary", "Open calls needing follow-up", "Explain the columns here"],
      es: ["Resume las llamadas recientes", "Muestra llamadas con seguimiento", "Explica las columnas aquí"],
    },
  },
  {
    screenId: "business.follow_ups",
    match: "/follow-ups",
    surface: "business",
    title: { en: "Follow-ups", es: "Seguimientos" },
    layout: "three-column-kanban-board",
    sections: ["to_call_back", "in_progress", "done_this_week"],
    capabilities: ["list-follow-ups", "update-follow-up-status", "add-follow-up-note"],
    quickPrompts: {
      en: ["List pending callbacks", "How does this board work?", "Go to recent calls"],
      es: ["Lista los seguimientos pendientes", "¿Cómo funciona este tablero?", "Ir a llamadas recientes"],
    },
  },
  {
    screenId: "business.context",
    match: "/context",
    surface: "business",
    title: { en: "Knowledge", es: "Conocimiento" },
    layout: "tabbed-knowledge-editor",
    sections: ["business_facts", "agent_style", "faqs_answers", "unanswered_questions", "publish_diff"],
    capabilities: ["draft-faq", "inspect-unanswered-questions", "review-published-profile"],
    quickPrompts: {
      en: ["What questions couldn't the agent answer?", "Draft a new FAQ about hours", "Explain draft vs published"],
      es: ["¿Qué preguntas no pudo responder el agente?", "Crea un borrador de FAQ de horarios", "Explica borrador vs publicado"],
    },
  },
  {
    screenId: "business.usage",
    match: "/usage",
    surface: "business",
    title: { en: "Usage", es: "Uso" },
    layout: "metrics-and-trend-cards",
    sections: ["minutes_quota", "quality_trend", "call_volume"],
    capabilities: ["check-minutes-usage", "navigate-billing"],
    quickPrompts: {
      en: ["How many minutes have we used?", "Go to billing settings"],
      es: ["¿Cuántos minutos llevamos usados?", "Ir a facturación"],
    },
  },
  {
    screenId: "business.settings",
    match: "/settings",
    surface: "business",
    title: { en: "Business settings", es: "Configuración del negocio" },
    layout: "tabbed-settings-panel",
    sections: ["business_profile", "team", "numbers", "tools", "branding", "billing"],
    capabilities: ["navigate-settings-tabs", "explain-settings"],
    quickPrompts: {
      en: ["What can I configure here?", "Go to Dashboard", "Search help guides"],
      es: ["¿Qué puedo configurar aquí?", "Ir al Inicio", "Buscar guías de ayuda"],
    },
  },
  {
    screenId: "business.setup",
    match: "/setup",
    surface: "business",
    title: { en: "Setup wizard", es: "Asistente de configuración" },
    layout: "step-by-step-wizard",
    sections: ["business_info", "faqs", "test_call", "go_live"],
    capabilities: ["guide-onboarding", "draft-faq"],
    quickPrompts: {
      en: ["What is left to go live?", "Help me draft starter FAQs"],
      es: ["¿Qué falta para salir a producción?", "Ayúdame a redactar FAQs iniciales"],
    },
  },
  {
    screenId: "business.help",
    match: "/help",
    surface: "business",
    title: { en: "Help & guides", es: "Ayuda y guías" },
    layout: "split-doc-list-and-reader",
    sections: ["help_index", "markdown_reader"],
    capabilities: ["search-help-docs"],
    quickPrompts: {
      en: ["How do I publish knowledge changes?", "How do follow-ups work?"],
      es: ["¿Cómo publico cambios en el conocimiento?", "¿Cómo funcionan los seguimientos?"],
    },
  },
  {
    screenId: "console.business_detail",
    match: "/console/businesses/",
    surface: "console",
    title: { en: "Console · Business detail", es: "Consola · Detalle del negocio" },
    layout: "record-detail-with-tabs",
    sections: ["business_overview", "phone_numbers", "feature_switches", "usage_and_cost", "billing", "audit_log"],
    capabilities: ["toggle-business-feature", "inspect-business-health", "view-as-business"],
    quickPrompts: {
      en: ["Enable AI assistant for this business", "Summarize this business's status", "Go to Features catalog"],
      es: ["Activar asistente IA para este negocio", "Resume el estado de este negocio", "Ir al catálogo de funciones"],
    },
  },
  {
    screenId: "console.businesses",
    match: "/console/businesses",
    surface: "console",
    title: { en: "Console · All businesses", es: "Consola · Todos los negocios" },
    layout: "platform-overview-table",
    sections: ["platform_kpis", "businesses_table"],
    capabilities: ["list-businesses", "toggle-business-feature", "navigate-console"],
    quickPrompts: {
      en: ["Summarize all businesses right now", "Check platform health", "Open Features rollout"],
      es: ["Resume todos los negocios ahora", "Revisar salud de la plataforma", "Abrir funciones por negocio"],
    },
  },
  {
    screenId: "console.features",
    match: "/console/features",
    surface: "console",
    title: { en: "Console · Features", es: "Consola · Funciones" },
    layout: "catalog-table-with-rollout-drawer",
    sections: ["feature_catalog_table", "per_business_rollout_sheet", "kill_switch_dialog"],
    capabilities: ["list-features", "toggle-business-feature"],
    quickPrompts: {
      en: ["Which features are off by default?", "Enable ai_assistant for a business", "Explain the kill switch"],
      es: ["¿Qué funciones están apagadas por defecto?", "Activar ai_assistant para un negocio", "Explica el interruptor global"],
    },
  },
  {
    screenId: "console.docs",
    match: "/console/docs",
    surface: "console",
    title: { en: "Console · Documentation", es: "Consola · Documentación" },
    layout: "filterable-docs-hub",
    sections: ["language_filter", "domain_multifilter", "doc_list", "html_markdown_viewer"],
    capabilities: ["search-project-docs"],
    quickPrompts: {
      en: ["Search docs for deployment checklist", "Find Fumifaster onboarding steps", "Summarize active priorities"],
      es: ["Busca la lista de despliegue en docs", "Encuentra los pasos de Fumifaster", "Resume las prioridades activas"],
    },
  },
  {
    screenId: "console.health",
    match: "/console/health",
    surface: "console",
    title: { en: "Console · System health", es: "Consola · Salud del sistema" },
    layout: "status-cards-and-queues",
    sections: ["agent_status", "score_jobs_queue", "error_counters"],
    capabilities: ["check-system-health", "navigate-jobs"],
    quickPrompts: {
      en: ["Is the platform healthy right now?", "Go to Background jobs"],
      es: ["¿La plataforma está saludable ahora?", "Ir a trabajos en segundo plano"],
    },
  },
  {
    screenId: "console.approvals",
    match: "/console/approvals",
    surface: "console",
    title: { en: "Console · Approvals", es: "Consola · Aprobaciones" },
    layout: "review-queue-list",
    sections: ["pending_partner_requests", "diff_preview", "approve_reject_actions"],
    capabilities: ["explain-approval-queue", "navigate-console"],
    quickPrompts: {
      en: ["Explain how partner approvals work", "Go to All businesses"],
      es: ["Explica cómo funcionan las aprobaciones", "Ir a todos los negocios"],
    },
  },
  {
    screenId: "console.generic",
    match: "/console",
    surface: "console",
    title: { en: "Platform console", es: "Consola de administración" },
    layout: "console-workspace",
    sections: ["console_sidebar", "main_workspace"],
    capabilities: ["list-businesses", "check-system-health", "search-project-docs", "toggle-business-feature"],
    quickPrompts: {
      en: ["Summarize platform status", "Search internal docs", "Go to Features"],
      es: ["Resume el estado de la plataforma", "Buscar en documentación interna", "Ir a Funciones"],
    },
  },
];

export function resolveScreenMeta(pathname: string): ScreenDefinition {
  const found = SCREEN_CATALOG.find((s) => (s.match.endsWith("/") ? pathname.startsWith(s.match) && pathname.length > s.match.length : pathname === s.match || pathname.startsWith(s.match + "/")));
  if (found) return found;
  return {
    screenId: pathname.startsWith("/console") ? "console.generic" : "business.generic",
    match: pathname,
    surface: pathname.startsWith("/console") ? "console" : "business",
    title: { en: pathname.startsWith("/console") ? "Platform console" : "Portal", es: pathname.startsWith("/console") ? "Consola" : "Portal" },
    layout: "standard-page",
    sections: ["main"],
    capabilities: ["navigate"],
    quickPrompts: {
      en: ["What can I do on this screen?", "Take me to Dashboard"],
      es: ["¿Qué puedo hacer en esta pantalla?", "Llévame al Inicio"],
    },
  };
}

/** Extract compact route-level entity info (e.g. callId or tenantId) from pathname. */
export function extractSelectedEntityFromPath(pathname: string): ScreenContextSnapshot["selectedEntity"] {
  const callMatch = pathname.match(/^\/calls\/([0-9a-f-]{36})$/i);
  if (callMatch) return { kind: "call", id: callMatch[1]! };
  const bizMatch = pathname.match(/^\/console\/businesses\/([^/]+)$/);
  if (bizMatch) return { kind: "business", id: decodeURIComponent(bizMatch[1]!) };
  return null;
}
