import { Outlet, createFileRoute, notFound } from "@tanstack/react-router";
import { SettingsLayout } from "../../components/patterns/settings";
import { canAny } from "../../components/shell/nav";
import type { BusinessPermission } from "../../lib/access";
import { setupMessages as m } from "../../messages/setup";

/** Each settings page and the permission that opens it. */
export const SETTINGS_PAGES: Array<{ to: string; label: string; permission: BusinessPermission }> = [
  { to: "/settings/team", label: m.nav.team, permission: "team:manage" },
  { to: "/settings/business", label: m.nav.business, permission: "settings:edit" },
  { to: "/settings/numbers", label: m.nav.numbers, permission: "numbers:manage" },
  { to: "/settings/tools", label: m.nav.tools, permission: "tools:configure" },
];

/** Business setup (P7). Only roles that manage something here see it (Owner and Admin today). */
export const Route = createFileRoute("/_app/settings")({
  beforeLoad: ({ context, location }) => {
    const allowed = SETTINGS_PAGES.filter((p) => canAny(context.shell, [p.permission]));
    if (allowed.length === 0) throw notFound();
    const page = SETTINGS_PAGES.find((p) => location.pathname.startsWith(p.to));
    if (page && !allowed.includes(page)) throw notFound();
  },
  component: Settings,
});

function Settings() {
  const { shell } = Route.useRouteContext();
  return (
    <SettingsLayout title={m.title} intro={m.intro} items={SETTINGS_PAGES.filter((p) => canAny(shell, [p.permission]))}>
      <Outlet />
    </SettingsLayout>
  );
}
