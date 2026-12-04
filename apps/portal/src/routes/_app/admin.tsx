import { Link, Outlet, createFileRoute, notFound } from "@tanstack/react-router";
import type { PlatformPermission } from "../../lib/access";
import { adminMessages as m } from "../../messages/admin";

/** Platform admin area. Anyone else gets "not found" (the server functions check too). */
export const Route = createFileRoute("/_app/admin")({
  beforeLoad: ({ context, location }) => {
    if (!context.shell.isPlatformAdmin) throw notFound();
    const tab = tabs.find((t) => location.pathname.startsWith(t.to));
    if (tab && !tabAllowed(context.shell.platformPermissions, tab)) throw notFound();
  },
  component: AdminLayout,
});

/** Each tab with the platform permissions that open it (any one is enough). */
const tabs: Array<{ to: string; label: string; anyOf: PlatformPermission[] }> = [
  { to: "/admin/tenants", label: m.tabs.tenants, anyOf: ["tenants:read"] },
  { to: "/admin/rates", label: m.tabs.rates, anyOf: ["rates:manage", "usage:read"] },
  { to: "/admin/health", label: m.tabs.health, anyOf: ["health:read"] },
  { to: "/admin/new", label: m.tabs.new, anyOf: ["tenants:create"] },
];
const tabAllowed = (granted: readonly string[], tab: (typeof tabs)[number]) => tab.anyOf.some((p) => granted.includes(p));

function AdminLayout() {
  const { shell } = Route.useRouteContext();
  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">{m.title}</h1>
      <nav className="flex gap-1 overflow-x-auto border-b border-border" aria-label={m.title}>
        {tabs.filter((t) => tabAllowed(shell.platformPermissions, t)).map((t) => (
          <Link key={t.to} to={t.to} className="whitespace-nowrap border-b-2 border-transparent px-3 py-2 text-sm" activeProps={{ className: "border-primary font-medium" }}>
            {t.label}
          </Link>
        ))}
      </nav>
      <Outlet />
    </section>
  );
}
