import { Outlet, createFileRoute, notFound } from "@tanstack/react-router";
import { consoleGroups, consoleItemAllowed } from "../../components/shell/nav";

/**
 * Admin and developer console (P8): platform staff only. Each page needs its own platform
 * permission; without it the page is "not found", like the whole console for everyone else.
 */
export const Route = createFileRoute("/_app/console")({
  beforeLoad: ({ context, location }) => {
    if (!context.shell.isPlatformAdmin) throw notFound();
    const item = consoleGroups.flatMap((g) => g.items).find((i) => location.pathname.startsWith(i.to));
    if (item && !consoleItemAllowed(context.shell, item)) throw notFound();
  },
  component: Outlet,
});
