import { useQuery } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import { canAny } from "../../components/shell/nav";
import { Card } from "../../components/ui/card";
import { cn } from "../../lib/utils";
import { usageMessages as m } from "../../messages/usage";
import { getUsage } from "../../server/fns";
import { currentLocale } from "../../lib/i18n";

/** A business's usage this billing period (B2): minutes only, never money. */
export const Route = createFileRoute("/_app/usage")({
  beforeLoad: ({ context }) => {
    if (!canAny(context.shell, ["insights:read"])) throw notFound();
  },
  component: Usage,
});

const date = (iso: string) => new Date(iso).toLocaleDateString(currentLocale(), { dateStyle: "medium" });

function Bar({ value, max, tone }: { value: number; max: number; tone: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full rounded-full", tone)} style={{ width: `${pct}%` }} />
    </div>
  );
}

function Usage() {
  const { shell } = Route.useRouteContext();
  const query = useQuery({ queryKey: ["usage", shell.active?.tenantId], queryFn: () => getUsage(), refetchInterval: 60_000 });
  const u = query.data;
  if (query.isLoading) return <p className="text-muted-foreground">…</p>;
  if (!u) return <p className="text-muted-foreground">{m.noCalls}</p>;
  const usedPct = u.includedMinutes > 0 ? u.usedMinutes / u.includedMinutes : 0;
  const maxDay = Math.max(1, ...u.days.map((d) => d.minutes));
  return (
    <section className="max-w-4xl space-y-5" data-testid="usage">
      <div>
        <h1 className="text-xl font-semibold">{m.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{m.intro}</p>
        <p className="mt-1 text-sm text-muted-foreground">{m.period(date(u.periodStart), date(new Date(new Date(u.periodEnd).getTime() - 1).toISOString()))}</p>
      </div>
      {u.notices.map((n) => (
        <div key={n.id} className="flex gap-2 rounded-lg border border-warn/30 bg-warn/10 p-3 text-sm text-warn" role="status" data-testid="usage-notice">
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          {m.notice(n.kind)}
        </div>
      ))}
      <div className="grid gap-3 sm:grid-cols-2">
        <Card className="space-y-2 p-4">
          <div className="text-xs text-muted-foreground">{m.used}</div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums" data-testid="used-minutes">
              {u.usedMinutes.toLocaleString(currentLocale())}
            </span>
            <span className="text-sm text-muted-foreground">{m.of(u.includedMinutes)}</span>
          </div>
          <Bar value={u.usedMinutes} max={u.includedMinutes} tone={usedPct >= 1 ? "bg-live" : usedPct >= 0.8 ? "bg-warn" : "bg-primary"} />
          <div className="text-xs text-muted-foreground">{m.calls(u.calls)}</div>
        </Card>
        <Card className="space-y-2 p-4">
          <div className="text-xs text-muted-foreground">{m.extra}</div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums" data-testid="extra-minutes">
              {u.extraMinutes > 0 ? u.extraMinutes.toLocaleString(currentLocale()) : m.extraNone}
            </span>
          </div>
          {u.extraLimit > 0 && <Bar value={u.extraMinutes} max={u.extraLimit} tone={u.extraMinutes >= u.extraLimit ? "bg-live" : "bg-warn"} />}
          <div className="text-xs text-muted-foreground">{m.extraOf(u.extraLimit)}</div>
        </Card>
      </div>
      <Card className="p-4">
        <div className="mb-3 text-xs text-muted-foreground">{m.byDay}</div>
        {u.days.length === 0 ? (
          <p className="text-sm text-muted-foreground">{m.noCalls}</p>
        ) : (
          <ul className="space-y-1.5" data-testid="usage-days">
            {u.days.map((d) => (
              <li key={d.day} className="grid grid-cols-[6.5rem_1fr_6rem] items-center gap-3 text-sm">
                <span className="tabular-nums text-muted-foreground">{d.day}</span>
                <span className="h-2 rounded-full bg-primary/70" style={{ width: `${Math.max(2, (d.minutes / maxDay) * 100)}%` }} />
                <span className="text-right tabular-nums">
                  {d.minutes} min · {d.calls}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}
