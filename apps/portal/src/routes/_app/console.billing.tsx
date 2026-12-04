import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Card } from "../../components/ui/card";
import { formatMxn } from "../../lib/money";
import { getBillingDashboard } from "../../server/fns";

/** Billing dashboard (billing plan B7): monthly recurring revenue and the businesses that need attention. */
export const Route = createFileRoute("/_app/console/billing")({
  component: BillingDashboard,
});

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });

function Stat({ label, value, testId }: { label: string; value: ReactNode; testId?: string }) {
  return (
    <Card className="p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums" data-testid={testId}>
        {value}
      </div>
    </Card>
  );
}

type Row = Awaited<ReturnType<typeof getBillingDashboard>>["pastDue"][number];

function Section({ title, empty, rows, detail, testId }: { title: string; empty: string; rows: Row[]; detail: (r: Row) => ReactNode; testId: string }) {
  return (
    <section className="space-y-2" data-testid={testId}>
      <h2 className="text-sm font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
          {rows.map((r) => (
            <li key={r.tenantId} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
              <Link to="/console/businesses/$tenantId" params={{ tenantId: r.tenantId }} className="font-medium text-primary hover:underline">
                {r.name}
              </Link>
              <span className="text-muted-foreground">{r.plan}</span>
              <span className="ml-auto">{detail(r)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function BillingDashboard() {
  const query = useQuery({ queryKey: ["console", "billing-dashboard"], queryFn: () => getBillingDashboard(), refetchInterval: 60_000 });
  const d = query.data;
  if (!d) return <p className="text-muted-foreground">…</p>;
  const t = d.totals;
  return (
    <section className="max-w-5xl space-y-5" data-testid="billing-dashboard">
      <div>
        <h1 className="text-xl font-semibold">Billing</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Monthly recurring revenue is what active and past-due businesses pay each month (MXN, tax included). A failed payment has a 7-day grace period; after it, calls pause until the business pays.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Monthly recurring revenue" value={formatMxn(t.mrr)} testId="mrr" />
        <Stat label="Active" value={t.active} />
        <Stat label="On trial" value={t.trial} />
        <Stat label="Past due" value={t.past_due} testId="count-past-due" />
        <Stat label="Suspended" value={t.suspended} />
        <Stat label="Canceled this month" value={t.canceled_month} />
      </div>
      <Section title="Trials ending this week" empty="No trials end this week." rows={d.trialsEnding} detail={(r) => `ends ${day(r.trialEndsAt!)}`} testId="trials-ending" />
      <Section title="Past due" empty="Nobody is past due." rows={d.pastDue} detail={(r) => (r.graceEndsAt ? `grace ends ${day(r.graceEndsAt)}` : "")} testId="past-due" />
      <Section title="Paused for billing" empty="No business is paused for billing." rows={d.suspended} detail={(r) => r.billingSuspension} testId="suspended-billing" />
      <Section
        title="Price changes announced"
        empty="No price changes pending."
        rows={d.priceChanges}
        detail={(r) => (r.priceChange ? `${formatMxn(r.priceChange.amountMxn)} from ${day(r.priceChange.at)}` : "")}
        testId="price-changes"
      />
    </section>
  );
}
