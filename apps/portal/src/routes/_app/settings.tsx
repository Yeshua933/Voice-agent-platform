import { Outlet, createFileRoute, notFound } from "@tanstack/react-router";
import { SettingsLayout } from "../../components/patterns/settings";
import { canAny } from "../../components/shell/nav";
import type { BusinessPermission } from "../../lib/access";
import { setupMessages as m } from "../../messages/setup";

/** Each settings page and the permission that opens it. */
export const SETTINGS_PAGES: Array<{ to: string; label: string; permission: BusinessPermission; feature?: string }> = [
  { to: "/settings/team", get label() { return m.nav.team; }, permission: "team:manage" },
  { to: "/settings/business", get label() { return m.nav.business; }, permission: "settings:edit" },
  { to: "/settings/numbers", get label() { return m.nav.numbers; }, permission: "numbers:manage" },
  { to: "/settings/tools", get label() { return m.nav.tools; }, permission: "tools:configure" },
  { to: "/settings/branding", get label() { return m.nav.branding; }, permission: "branding:edit", feature: "branding" },
  { to: "/settings/billing", get label() { return m.nav.billing; }, permission: "billing:read" },
];

type ShellLike = Parameters<typeof canAny>[0];
export const pageAllowed = (shell: ShellLike, p: (typeof SETTINGS_PAGES)[number]) => canAny(shell, [p.permission]) && (!p.feature || Boolean(shell.features[p.feature]));

/** Business setup (P7). Only roles that manage something here see it (Owner and Admin today). */
export const Route = createFileRoute("/_app/settings")({
  beforeLoad: ({ context, location }) => {
    const allowed = SETTINGS_PAGES.filter((p) => pageAllowed(context.shell, p));
    if (allowed.length === 0) throw notFound();
    const page = SETTINGS_PAGES.find((p) => location.pathname.startsWith(p.to));
    if (page && !allowed.includes(page)) throw notFound();
  },
  component: Settings,
});

function Settings() {
  const { shell } = Route.useRouteContext();
  return (
    <SettingsLayout title={m.title} intro={m.intro} items={SETTINGS_PAGES.filter((p) => pageAllowed(shell, p))}>
      <Outlet />
    </SettingsLayout>
  );
}
