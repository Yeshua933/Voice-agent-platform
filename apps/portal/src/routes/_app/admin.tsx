import { Outlet, createFileRoute, notFound, redirect } from "@tanstack/react-router";

/** The admin pages moved to /console in P8. Old links still work for platform staff. */
const MOVED: Record<string, string> = { "/admin/tenants": "/console/businesses", "/admin/rates": "/console/rates", "/admin/health": "/console/health", "/admin/new": "/console/new" };

export const Route = createFileRoute("/_app/admin")({
  beforeLoad: ({ context, location }) => {
    if (!context.shell.isPlatformAdmin) throw notFound();
    throw redirect({ to: MOVED[location.pathname.replace(/\/$/, "")] ?? "/console" });
  },
  component: Outlet,
});
