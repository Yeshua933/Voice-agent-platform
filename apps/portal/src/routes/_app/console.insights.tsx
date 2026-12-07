import { Link, Outlet, createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { cn } from "../../lib/utils";

/**
 * Knowledge insights (console plan C1): what callers ask across customers, how well each customer's
 * agent answers, and where we can help. Tabs share the range in the address (?days=).
 */
export const Route = createFileRoute("/_app/console/insights")({
  validateSearch: z.object({ days: z.union([z.literal(7), z.literal(30), z.literal(90)]).catch(30) }),
  component: InsightsLayout,
});

const TABS = [
  { to: "/console/insights", label: "Overview", exact: true },
  { to: "/console/insights/topics", label: "Topics" },
  { to: "/console/insights/customers", label: "Customers" },
] as const;

function InsightsLayout() {
  const { days } = Route.useSearch();
  return (
    <section className="max-w-6xl space-y-5" data-testid="insights">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold">Knowledge insights</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">What callers ask across customers, how well each agent answers, and where we can help. Topic kinds and counts only: no caller's words.</p>
        </div>
        <div className="flex gap-1 rounded-lg bg-muted p-1" role="group" aria-label="Range">
          {([7, 30, 90] as const).map((d) => (
            <Link
              key={d}
              to="."
              search={{ days: d }}
              className={cn("rounded-md px-3 py-1 text-sm", d === days ? "bg-surface font-medium shadow-sm" : "text-muted-foreground hover:text-foreground")}
              data-testid={`range-${d}`}
            >
              {d} days
            </Link>
          ))}
        </div>
      </div>
      <nav className="flex gap-1 overflow-x-auto border-b border-border" aria-label="Insights">
        {TABS.map((t) => (
          <Link
            key={t.to}
            to={t.to}
            search={{ days }}
            activeOptions={{ exact: "exact" in t, includeSearch: false }}
            className="-mb-px whitespace-nowrap border-b-2 border-transparent px-2 pb-2 pt-1 text-sm font-medium text-muted-foreground hover:text-foreground"
            activeProps={{ className: "!border-primary !text-foreground", "aria-current": "page" }}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <Outlet />
    </section>
  );
}
