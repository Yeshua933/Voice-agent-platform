import { useQueryClient } from "@tanstack/react-query";
import { Link, Outlet, createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Select } from "../components/ui/input";
import { layoutMessages as m } from "../messages/layout";
import { getShell, setActiveBusiness } from "../server/fns";

/** Signed-in layout: navigation, business switcher and sign-out around every portal page. */
export const Route = createFileRoute("/_app")({
  beforeLoad: async () => {
    const shell = await getShell();
    if (!shell) throw redirect({ to: "/sign-in" });
    return { shell };
  },
  component: AppLayout,
});

const navItems = [
  { to: "/calls", label: m.nav.calls },
  { to: "/follow-ups", label: m.nav.followUps },
  { to: "/context", label: m.nav.context },
  { to: "/settings/team", label: m.nav.team },
] as const;

function AppLayout() {
  const { shell } = Route.useRouteContext();
  const router = useRouter();
  const queryClient = useQueryClient();

  const switchBusiness = async (tenantId: string) => {
    await setActiveBusiness({ data: { tenantId } });
    queryClient.clear();
    await router.invalidate();
  };
  const signOut = async () => {
    await fetch("/api/auth/sign-out", { method: "POST" });
    queryClient.clear();
    await router.navigate({ to: "/sign-in" });
  };

  return (
    <div className="min-h-screen">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2">
          <span className="font-semibold">{m.appName}</span>
          <nav className="-mx-1 flex max-w-full gap-1 overflow-x-auto" aria-label="Main">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="whitespace-nowrap rounded-md px-2 py-1 text-sm hover:bg-muted"
                activeProps={{ className: "bg-muted font-medium" }}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {shell.memberships.length > 1 ? (
              <label className="flex items-center gap-1 text-sm">
                <span className="sr-only">{m.business}</span>
                <Select value={shell.active?.tenantId} onChange={(e) => void switchBusiness(e.target.value)} data-testid="business-switcher">
                  {shell.memberships.map((b) => (
                    <option key={b.tenantId} value={b.tenantId}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </label>
            ) : (
              <span className="text-sm" data-testid="business-name">
                {shell.active?.name}
              </span>
            )}
            {shell.active && <Badge>{m.roles[shell.active.role] ?? shell.active.role}</Badge>}
            {shell.isPlatformAdmin && (
              <Badge className="border-primary text-primary" data-testid="admin-badge">
                {m.platformAdmin}
              </Badge>
            )}
            <Button variant="ghost" size="sm" onClick={() => void signOut()} title={shell.email}>
              {m.signOut}
            </Button>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-7xl px-4 py-4">
        <Outlet />
      </div>
    </div>
  );
}
