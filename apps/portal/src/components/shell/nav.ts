// Sidebar navigation, grouped by what people do. Add a page here and it appears in the sidebar,
// the phone menu and the Ctrl+K search for everyone whose role allows it. Sections with no
// visible items are not shown.
import { Activity, BookOpen, CircleHelp, FileText, Lightbulb, Gauge, Building2, CircleDollarSign, CreditCard, TrendingUp, Wallet, KeyRound, Rocket, Languages, Mail, LayoutDashboard, ListChecks, ListRestart, Phone, PlayCircle, Plus, Radio, ScrollText, Settings, ShieldAlert, SlidersHorizontal, ToggleRight, Users, type LucideIcon } from "lucide-react";
import type { BusinessPermission, PlatformPermission } from "../../lib/access";
import { layoutMessages as m } from "../../messages/layout";
import type { Shell } from "./types";

export type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Shown when the active business grants any of these. */
  anyOf?: BusinessPermission[];
  /** Shown to platform staff only. */
  platform?: boolean;
  /** Console pages: shown when the platform role grants any of these. */
  platformAnyOf?: PlatformPermission[];
  /** Shown only when this feature is switched on for the active business (P4). */
  feature?: string;
};
export type NavGroup = { label: string; items: NavItem[] };

export const navGroups: NavGroup[] = [
  {
    get label() { return m.groups.work; },
    items: [
      { to: "/dashboard", get label() { return m.nav.dashboard; }, icon: LayoutDashboard, anyOf: ["calls:read"] },
      { to: "/calls", get label() { return m.nav.calls; }, icon: Phone, anyOf: ["calls:read"] },
      { to: "/follow-ups", get label() { return m.nav.followUps; }, icon: ListChecks, anyOf: ["follow_ups:read", "follow_ups:read_assigned"], feature: "follow_ups" },
    ],
  },
  { get label() { return m.groups.agent; }, items: [{ to: "/context", get label() { return m.nav.context; }, icon: BookOpen, anyOf: ["context:read"] }] },
  { get label() { return m.groups.insights; }, items: [{ to: "/usage", get label() { return m.nav.usage; }, icon: Gauge, anyOf: ["insights:read"] }] },
  {
    get label() { return m.groups.setup; },
    items: [
      { to: "/settings/team", get label() { return m.nav.team; }, icon: Users, anyOf: ["team:manage"] },
      { to: "/settings/business", get label() { return m.nav.settings; }, icon: Settings, anyOf: ["settings:edit", "numbers:manage", "tools:configure"] },
      { to: "/help", get label() { return m.nav.help; }, icon: CircleHelp, anyOf: ["calls:read"] },
    ],
  },
  { get label() { return m.groups.platform; }, items: [{ to: "/console/businesses", get label() { return m.nav.admin; }, icon: LayoutDashboard, platform: true }] },
];

/** The admin console's own navigation (P8; P9 and P10 add Access and Developer). */
export const consoleGroups: NavGroup[] = [
  {
    label: m.console.groups.businesses,
    items: [
      { to: "/console/businesses", label: m.console.nav.businesses, icon: Building2, platformAnyOf: ["tenants:read"] },
      { to: "/console/new", label: m.console.nav.new, icon: Plus, platformAnyOf: ["tenants:create", "requests:submit"] },
      { to: "/console/approvals", label: "Approvals", icon: ListChecks, platformAnyOf: ["requests:review", "requests:submit"] },
      { to: "/console/onboarding", label: m.console.nav.onboarding, icon: Rocket, platformAnyOf: ["tenants:read"] },
      { to: "/console/languages", label: m.console.nav.languages, icon: Languages, platformAnyOf: ["tenants:create"] },
      { to: "/console/templates", label: m.console.nav.templates, icon: BookOpen, platformAnyOf: ["tenants:create"] },
      { to: "/console/insights", label: m.console.nav.insights, icon: Lightbulb, platformAnyOf: ["tenants:read"] },
    ],
  },
  {
    label: m.console.groups.billing,
    items: [
      { to: "/console/plans", label: m.console.nav.plans, icon: CreditCard, platformAnyOf: ["tenants:read"] },
      { to: "/console/billing", label: m.console.nav.billing, icon: Wallet, platformAnyOf: ["usage:read"] },
      { to: "/console/margin", label: m.console.nav.margin, icon: TrendingUp, platformAnyOf: ["usage:read"] },
    ],
  },
  {
    label: m.console.groups.access,
    items: [
      { to: "/console/features", label: m.console.nav.features, icon: ToggleRight, platformAnyOf: ["features:manage", "features:kill_switch"] },
      { to: "/console/roles", label: m.console.nav.roles, icon: KeyRound, platformAnyOf: ["roles:manage"] },
      { to: "/console/team", label: m.console.nav.team, icon: Users, platformAnyOf: ["platform_team:manage"] },
    ],
  },
  {
    label: m.console.groups.operations,
    items: [
      { to: "/console/rates", label: m.console.nav.rates, icon: CircleDollarSign, platformAnyOf: ["rates:manage", "usage:read"] },
      { to: "/console/health", label: m.console.nav.health, icon: Activity, platformAnyOf: ["health:read"] },
      { to: "/console/cost-guard", label: m.console.nav.costGuard, icon: ShieldAlert, platformAnyOf: ["usage:read"] },
      { to: "/console/audit", label: m.console.nav.audit, icon: ScrollText, platformAnyOf: ["audit:read"] },
      { to: "/console/docs", label: m.console.nav.docs, icon: FileText, platformAnyOf: ["tenants:read"] },
    ],
  },
  {
    label: m.console.groups.developer,
    items: [
      { to: "/console/jobs", label: m.console.nav.jobs, icon: ListRestart, platformAnyOf: ["jobs:manage"] },
      { to: "/console/events", label: m.console.nav.events, icon: Radio, platformAnyOf: ["events:read"] },
      { to: "/console/config", label: m.console.nav.config, icon: SlidersHorizontal, platformAnyOf: ["config:read"] },
      { to: "/console/replay", label: m.console.nav.replay, icon: PlayCircle, platformAnyOf: ["replay:run"] },
      { to: "/console/outbox", label: m.console.nav.outbox, icon: Mail, platformAnyOf: ["config:read"] },
    ],
  },
];

export function consoleItemAllowed(shell: Shell, item: NavItem): boolean {
  if(shell.platformRole==="partner" && item.to==="/console/plans") return false;
  return (item.platformAnyOf ?? []).some((p) => shell.platformPermissions.includes(p));
}

export function visibleConsoleGroups(shell: Shell): NavGroup[] {
  return consoleGroups.map((g) => ({ ...g, items: g.items.filter((i) => consoleItemAllowed(shell, i)) })).filter((g) => g.items.length > 0);
}

/** Does the active business grant any of these permissions? */
export function canAny(shell: Shell, permissions: readonly BusinessPermission[]): boolean {
  return permissions.some((p) => shell.active?.permissions.includes(p));
}

function allowed(shell: Shell, item: NavItem): boolean {
  if (item.platform) return shell.isPlatformAdmin;
  if (item.feature && !shell.features[item.feature]) return false;
  return canAny(shell, item.anyOf ?? []);
}

export function visibleGroups(shell: Shell): NavGroup[] {
  return navGroups.map((g) => ({ ...g, items: g.items.filter((i) => allowed(shell, i)) })).filter((g) => g.items.length > 0);
}

/** Where to land when the page asked for is not allowed (e.g. Staff opening /calls). */
export function homeFor(shell: Shell): string | null {
  return visibleGroups(shell)[0]?.items[0]?.to ?? null;
}

/** Label for the top bar: the section you are in and, on a record page, the record. */
export function crumbsFor(pathname: string): Array<{ label: string; to?: string }> {
  const all = navGroups.flatMap((g) => g.items);
  if (pathname.startsWith("/console")) {
    const item = consoleGroups.flatMap((g) => g.items).find((i) => pathname.startsWith(i.to));
    const crumbs: Array<{ label: string; to?: string }> = [{ label: m.nav.admin, to: "/console/businesses" }];
    if (item) crumbs.push({ label: item.label, to: pathname === item.to ? undefined : item.to });
    if (item?.to === "/console/businesses" && pathname.length > item.to.length + 1) crumbs.push({ label: m.console.business });
    return crumbs;
  }
  if (pathname.startsWith("/settings")) return [{ label: m.settingsCrumb }];
  const section = all.find((i) => pathname === i.to || pathname.startsWith(i.to + "/"));
  if (!section) return [];
  if (section.to === "/calls" && pathname.length > "/calls/".length) return [{ label: section.label, to: "/calls" }, { label: m.call }];
  return [{ label: section.label }];
}
