import { Link, Outlet, createFileRoute, notFound } from "@tanstack/react-router";
import { adminMessages as m } from "../../messages/admin";

/** Platform admin area. Anyone else gets "not found" (the server functions check too). */
export const Route = createFileRoute("/_app/admin")({
  beforeLoad: ({ context }) => {
    if (!context.shell.isPlatformAdmin) throw notFound();
  },
  component: AdminLayout,
});

const tabs = [
  { to: "/admin/tenants", label: m.tabs.tenants },
  { to: "/admin/rates", label: m.tabs.rates },
  { to: "/admin/health", label: m.tabs.health },
  { to: "/admin/new", label: m.tabs.new },
] as const;

function AdminLayout() {
  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">{m.title}</h1>
      <nav className="flex gap-1 overflow-x-auto border-b border-border" aria-label={m.title}>
        {tabs.map((t) => (
          <Link key={t.to} to={t.to} className="whitespace-nowrap border-b-2 border-transparent px-3 py-2 text-sm" activeProps={{ className: "border-primary font-medium" }}>
            {t.label}
          </Link>
        ))}
      </nav>
      <Outlet />
    </section>
  );
}
