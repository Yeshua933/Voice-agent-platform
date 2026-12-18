// Visible text for the app shell (gate D2: English now, one messages file per screen).
import { ROLE_LABELS } from "../lib/access";
import { catalogue } from "../lib/i18n";
const en = {
  appName: "Call portal",
  settingsCrumb: "Settings",
  nav: { dashboard: "Dashboard", calls: "Calls", followUps: "Follow-ups", context: "Knowledge", usage: "Usage", team: "Team", settings: "Business settings", help: "Help & guides", admin: "Admin console" },
  groups: { work: "Work", agent: "Agent", insights: "Insights", setup: "Setup", platform: "Platform" },
  viewingAs: (name: string) => `You are viewing ${name} as platform admin. Every call you open is logged.`,
  viewingAsPartner: (name: string) => `Co-founder / Partner · ${name} · Live changes go through technical review except follow-ups`,
  stopViewing: "Stop viewing",
  skipToContent: "Skip to content",
  billingBanner: {
    suspended: (name: string, why: string) => `Calls to ${name} are paused (${why}). Your call history is still here.`,
    trial: (date: string) => `Your free trial ends on ${date}. Choose a plan to keep your agent answering; nothing is charged on its own.`,
    pastDue: (date: string) => `Your last payment failed. Update your payment method by ${date} to keep your agent answering.`,
    priceChange: (amount: string, date: string) => `From ${date}, your plan costs ${amount} a month.`,
    action: "Go to billing",
  },
  suspended: (name: string) => `${name} is suspended by the platform. Calls to its numbers are refused until it is reactivated; you can still read past calls.`,
  chooseBusiness: "Choose a business",
  switchBusiness: "Switch business",
  yourBusinesses: "Your businesses",
  business: "Business",
  signOut: "Sign out",
  platformAdmin: "Admin",
  platformAdminLong: "Platform admin",
  roles: { ...ROLE_LABELS, view_as: "Viewing as platform staff" } as Record<string, string>,
  roleAt: (role: string, business: string) => `${role} · ${business}`,
  openMenu: "Open menu",
  menu: "Menu",
  collapse: "Collapse sidebar",
  expand: "Expand sidebar",
  breadcrumb: "Breadcrumb",
  call: "Call",
  search: { button: "Search", placeholder: "Search pages, or calls by topic or last 4 digits", pages: "Pages", calls: "Calls", empty: "No matches.", searching: "Searching…", dialog: "Search" },
  notifications: {
    button: "Notifications",
    empty: "You're all caught up.",
    soon: "Alerts for new follow-ups and failed calls will show here.",
    costAlerts: "Cost alerts",
    alert: (kind: string, pct: number) =>
      kind === "platform_day" ? `Daily budget at ${pct}%` : kind === "platform_month" ? `Monthly budget at ${pct}%` : kind === "business_month"
              ? "A business passed its monthly cost alert"
              : kind === "extra_limit"
                ? "A business reached its extra-minutes limit"
                : kind === "usage_held"
                  ? "Unusual usage held for review"
                  : kind,
  },
  account: "Account",
  password: { menu: "Set or change password", title: "Set or change password", desc: "Choose a password with at least 8 characters so you can sign in anytime.", label: "New password", confirm: "Confirm password", mismatch: "Passwords do not match.", tooShort: "Password must be at least 8 characters.", save: "Save password", cancel: "Cancel", saved: "Password updated." },
  theme: { label: "Theme", system: "System", light: "Light", dark: "Dark" },
  language: { label: "Language", auto: (name: string) => `Automatic (${name})` },
  console: {
    title: "Platform console",
    back: "Back to the business",
    business: "Business",
    groups: { businesses: "Businesses", billing: "Billing", access: "Access", operations: "Operations", developer: "Developer" },
    nav: { businesses: "All businesses", new: "Add a business", approvals: "Approvals", onboarding: "Onboarding", languages: "Languages", templates: "Answer templates", insights: "Knowledge insights", plans: "Plans", billing: "Billing", margin: "Margin", features: "Features", roles: "Roles and permissions", team: "Platform team", rates: "Pricing and rates", health: "Health", costGuard: "Cost guard", audit: "Audit log", docs: "Documentation", jobs: "Background jobs", events: "Live-update events", config: "Configuration", replay: "Replay a call", outbox: "Outbox" },
  },
  comingSoon: (what: string, iteration: string) => `${what} is planned (iteration ${iteration}).`,
};

const es: typeof en = {
  appName: "Portal de llamadas",
  settingsCrumb: "Configuración",
  nav: { dashboard: "Inicio", calls: "Llamadas", followUps: "Seguimientos", context: "Conocimiento", usage: "Uso", team: "Equipo", settings: "Configuración del negocio", help: "Ayuda y guías", admin: "Consola de administración" },
  groups: { work: "Trabajo", agent: "Agente", insights: "Análisis", setup: "Ajustes", platform: "Plataforma" },
  viewingAs: (name: string) => `Estás viendo ${name} como administrador de la plataforma. Cada llamada que abras queda registrada.`,
  viewingAsPartner: (name: string) => `Cofundador / Socio · ${name} · Los cambios en vivo pasan por revisión técnica excepto seguimientos`,
  stopViewing: "Dejar de ver",
  skipToContent: "Saltar al contenido",
  billingBanner: {
    suspended: (name: string, why: string) => `Las llamadas a ${name} están en pausa (${why}). Tu historial de llamadas sigue aquí.`,
    trial: (date: string) => `Tu prueba gratis termina el ${date}. Elige un plan para que tu agente siga contestando; no se cobra nada automáticamente.`,
    pastDue: (date: string) => `No pudimos cobrar tu último pago. Actualiza tu método de pago antes del ${date} para que tu agente siga contestando.`,
    priceChange: (amount: string, date: string) => `A partir del ${date}, tu plan cuesta ${amount} al mes.`,
    action: "Ir a facturación",
  },
  suspended: (name: string) => `La plataforma suspendió ${name}. Las llamadas a sus números se rechazan hasta que se reactive; puedes seguir leyendo las llamadas anteriores.`,
  chooseBusiness: "Elige un negocio",
  switchBusiness: "Cambiar de negocio",
  yourBusinesses: "Tus negocios",
  business: "Negocio",
  signOut: "Cerrar sesión",
  platformAdmin: "Admin",
  platformAdminLong: "Administrador de la plataforma",
  roles: {
    owner: "Dueño",
    admin: "Administrador",
    manager: "Gerente",
    staff: "Personal",
    viewer: "Solo lectura",
    platform_owner: "Admin técnico",
    developer: "Desarrollador",
    partner: "Cofundador / Socio",
    support: "Soporte",
    billing: "Facturación",
    view_as: "Viendo como personal de la plataforma",
  } as Record<string, string>,
  roleAt: (role: string, business: string) => `${role} · ${business}`,
  openMenu: "Abrir menú",
  menu: "Menú",
  collapse: "Contraer barra lateral",
  expand: "Expandir barra lateral",
  breadcrumb: "Ruta de navegación",
  call: "Llamada",
  search: { button: "Buscar", placeholder: "Busca páginas, o llamadas por tema o últimos 4 dígitos", pages: "Páginas", calls: "Llamadas", empty: "Sin resultados.", searching: "Buscando…", dialog: "Buscar" },
  notifications: {
    button: "Notificaciones",
    empty: "Estás al día.",
    soon: "Aquí aparecerán avisos de nuevos seguimientos y llamadas fallidas.",
    costAlerts: "Alertas de costo",
    alert: (kind: string, pct: number) =>
      kind === "platform_day" ? `Presupuesto diario al ${pct}%` : kind === "platform_month" ? `Presupuesto mensual al ${pct}%` : kind === "business_month"
              ? "Un negocio superó su alerta mensual de costo"
              : kind === "extra_limit"
                ? "Un negocio alcanzó su límite de minutos extra"
                : kind === "usage_held"
                  ? "Uso inusual retenido para revisión"
                  : kind,
  },
  account: "Cuenta",
  password: { menu: "Crear o cambiar contraseña", title: "Crear o cambiar contraseña", desc: "Elige una contraseña de al menos 8 caracteres para entrar cuando quieras.", label: "Nueva contraseña", confirm: "Confirmar contraseña", mismatch: "Las contraseñas no coinciden.", tooShort: "La contraseña debe tener al menos 8 caracteres.", save: "Guardar contraseña", cancel: "Cancelar", saved: "Contraseña guardada." },
  theme: { label: "Tema", system: "Sistema", light: "Claro", dark: "Oscuro" },
  language: { label: "Idioma", auto: (name: string) => `Automático (${name})` },
  console: {
    title: "Consola de plataforma",
    back: "Volver al negocio",
    business: "Negocio",
    groups: { businesses: "Negocios", billing: "Facturación", access: "Acceso", operations: "Operaciones", developer: "Desarrollo" },
    nav: {
      businesses: "Todos los negocios",
      new: "Agregar negocio",
      approvals: "Aprobaciones",
      onboarding: "Activación",
      languages: "Idiomas",
      templates: "Plantillas de respuesta",
      insights: "Hallazgos de conocimiento",
      plans: "Planes",
      billing: "Facturación",
      margin: "Margen",
      features: "Funciones",
      roles: "Roles y permisos",
      team: "Equipo de plataforma",
      rates: "Precios y tarifas",
      health: "Salud del sistema",
      costGuard: "Control de costos",
      audit: "Registro de auditoría",
      docs: "Documentación",
      jobs: "Trabajos en segundo plano",
      events: "Eventos en vivo",
      config: "Configuración",
      replay: "Repetir llamada",
      outbox: "Bandeja de salida",
    },
  },
  comingSoon: (what: string, iteration: string) => `${what} está planeado (iteración ${iteration}).`,
};

export const layoutMessages = catalogue(en, es);
