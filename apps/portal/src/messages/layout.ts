// Visible text for the app shell (gate D2: English now, one messages file per screen).
import { ROLE_LABELS } from "../lib/access";
export const layoutMessages = {
  appName: "Call portal",
  settingsCrumb: "Settings",
  nav: { calls: "Calls", followUps: "Follow-ups", context: "Knowledge", usage: "Usage", team: "Team", settings: "Business settings", admin: "Admin console" },
  groups: { work: "Work", agent: "Agent", insights: "Insights", setup: "Setup", platform: "Platform" },
  viewingAs: (name: string) => `You are viewing ${name} as platform admin. Every call you open is logged.`,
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
  theme: { label: "Theme", system: "System", light: "Light", dark: "Dark" },
  console: {
    title: "Platform console",
    back: "Back to the business",
    business: "Business",
    groups: { businesses: "Businesses", billing: "Billing", access: "Access", operations: "Operations", developer: "Developer" },
    nav: { businesses: "All businesses", new: "Add a business", plans: "Plans", billing: "Billing", margin: "Margin", features: "Features", roles: "Roles and permissions", team: "Platform team", rates: "Pricing and rates", health: "Health", costGuard: "Cost guard", audit: "Audit log", jobs: "Background jobs", events: "Live-update events", config: "Configuration", replay: "Replay a call", outbox: "Outbox" },
  },
  comingSoon: (what: string, iteration: string) => `${what} is planned (iteration ${iteration}).`,
};
