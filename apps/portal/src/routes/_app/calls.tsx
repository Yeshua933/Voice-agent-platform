import { Outlet, createFileRoute, notFound } from "@tanstack/react-router";
import { canAny } from "../../components/shell/nav";
import { callFiltersSchema } from "../../server/fns";

/**
 * Calls: the list (calls.index) and one call's record page (calls.$callId). This layout only
 * holds the list's search parameters, so going back from a call keeps the view and filters.
 */
export const Route = createFileRoute("/_app/calls")({
  beforeLoad: ({ context }) => {
    if (!canAny(context.shell, ["calls:read"])) throw notFound();
  },
  validateSearch: callFiltersSchema,
  component: Outlet,
});
