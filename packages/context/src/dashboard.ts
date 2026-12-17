// Configurable client dashboard model (presets, widget keys, validation and industry defaults).
// Stored per tenant in `tenants.dashboard_config` (jsonb) so each business sees what matters most.

export const DASHBOARD_WIDGET_KEYS = [
  "onboarding",
  "kpis",
  "highlights",
  "recent_calls",
  "follow_ups",
  "caller_questions",
  "usage",
  "agent_status",
] as const;

export type DashboardWidgetKey = (typeof DASHBOARD_WIDGET_KEYS)[number];

export const DASHBOARD_PRESETS = ["default", "hotel", "service", "custom"] as const;
export type DashboardPreset = (typeof DASHBOARD_PRESETS)[number];

export interface DashboardHighlight {
  label: string;
  detail: string;
}

export interface DashboardConfig {
  preset: DashboardPreset;
  widgets: DashboardWidgetKey[];
  focusTitle?: string;
  focusItems?: DashboardHighlight[];
}

export const PRESET_WIDGETS: Record<Exclude<DashboardPreset, "custom">, readonly DashboardWidgetKey[]> = {
  default: ["onboarding", "kpis", "recent_calls", "follow_ups", "caller_questions", "usage", "agent_status"],
  hotel: ["onboarding", "kpis", "highlights", "recent_calls", "caller_questions", "follow_ups", "agent_status", "usage"],
  service: ["onboarding", "kpis", "follow_ups", "recent_calls", "caller_questions", "agent_status", "usage"],
};

/** Pre-configured dashboard for the fictional Hoteles Brisa Nopal client demonstration. */
export const HOTEL_DEMO_DASHBOARD: DashboardConfig = {
  preset: "hotel",
  widgets: [...PRESET_WIDGETS.hotel],
  focusTitle: "Hoteles Brisa Nopal · Guía rápida de demostración",
  focusItems: [
    { label: "Mar · Cancún", detail: "Familiar y playa · Estándar $4,200 MXN ($210 USD) / Familiar $5,600 MXN ($280 USD), desayuno incluido" },
    { label: "Patio · Playa del Carmen", detail: "Solo adultos (+18) · Alberca rooftop · Boutique $3,400 MXN ($170 USD) · Day pass $850 MXN ($42 USD)" },
    { label: "Ceiba · Mérida", detail: "Negocios y pet-friendly (1 perro ≤10 kg) · Estándar $2,400 MXN ($120 USD), wifi y sala de trabajo" },
    { label: "Prueba en vivo (ES / EN)", detail: "Pide precios, horarios de alberca, cambia con \"Can we speak English?\" y prueba pedir una reserva para confirmar límites" },
  ],
};

const VALID_KEY = new Set<string>(DASHBOARD_WIDGET_KEYS);
const VALID_PRESET = new Set<string>(DASHBOARD_PRESETS);

export function defaultDashboardConfig(industry?: string | null, tenantId?: string | null): DashboardConfig {
  if (tenantId === "brisa-nopal-demo") return { ...HOTEL_DEMO_DASHBOARD, widgets: [...HOTEL_DEMO_DASHBOARD.widgets], focusItems: HOTEL_DEMO_DASHBOARD.focusItems?.map((i) => ({ ...i })) };
  if (industry === "hotel") return { preset: "hotel", widgets: [...PRESET_WIDGETS.hotel] };
  if (industry === "pest_control" || industry === "home_services") return { preset: "service", widgets: [...PRESET_WIDGETS.service] };
  return { preset: "default", widgets: [...PRESET_WIDGETS.default] };
}

/** Normalize raw stored jsonb into a safe DashboardConfig with deduplicated known widgets. */
export function resolveDashboardConfig(raw: unknown, industry?: string | null, tenantId?: string | null): DashboardConfig {
  if (!raw || typeof raw !== "object") return defaultDashboardConfig(industry, tenantId);
  const obj = raw as Record<string, unknown>;
  const preset: DashboardPreset = typeof obj.preset === "string" && VALID_PRESET.has(obj.preset) ? (obj.preset as DashboardPreset) : "custom";
  const seen = new Set<DashboardWidgetKey>();
  const widgets: DashboardWidgetKey[] = [];
  if (Array.isArray(obj.widgets)) {
    for (const item of obj.widgets) {
      if (typeof item === "string" && VALID_KEY.has(item) && !seen.has(item as DashboardWidgetKey)) {
        seen.add(item as DashboardWidgetKey);
        widgets.push(item as DashboardWidgetKey);
      }
    }
  }
  const fallback = defaultDashboardConfig(industry, tenantId);
  const focusTitle = typeof obj.focusTitle === "string" ? obj.focusTitle.trim().slice(0, 120) : undefined;
  const focusItems = Array.isArray(obj.focusItems)
    ? obj.focusItems
        .map((item) => {
          if (!item || typeof item !== "object") return null;
          const r = item as Record<string, unknown>;
          const label = typeof r.label === "string" ? r.label.trim().slice(0, 80) : "";
          const detail = typeof r.detail === "string" ? r.detail.trim().slice(0, 220) : "";
          return label && detail ? { label, detail } : null;
        })
        .filter((x): x is DashboardHighlight => Boolean(x))
        .slice(0, 6)
    : undefined;
  return {
    preset,
    widgets: widgets.length > 0 ? widgets : fallback.widgets,
    ...(focusTitle ? { focusTitle } : {}),
    ...(focusItems && focusItems.length > 0 ? { focusItems } : {}),
  };
}
