import { Link, createFileRoute } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useState } from "react";
import { industryName, pct, useInsights } from "../../components/console/insights";
import { Badge } from "../../components/ui/badge";
import { Input } from "../../components/ui/input";
import { cn } from "../../lib/utils";

export const Route = createFileRoute("/_app/console/insights/customers")({ component: Customers });

const scoreTone = (s: number) => (s >= 50 ? "warn" : s >= 20 ? "info" : "ok");

/** Customers ranked by how much help with their Knowledge would gain them, with the reasons and a pitch. */
function Customers() {
  const { data } = useInsights();
  const [search, setSearch] = useState("");
  const [onlyOpportunities, setOnlyOpportunities] = useState(true);
  if (!data) return <p className="text-muted-foreground">…</p>;
  const shown = data.customers.filter((c) => (!onlyOpportunities || c.score >= 20) && c.name.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
          <Input type="search" aria-label="Search customers" placeholder="Search customers" className="w-full pl-8" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="flex gap-1 rounded-lg bg-muted p-1" role="group" aria-label="Show">
          {[
            { on: true, label: "Opportunities" },
            { on: false, label: "All customers" },
          ].map((o) => (
            <button
              key={o.label}
              type="button"
              onClick={() => setOnlyOpportunities(o.on)}
              className={cn("rounded-md px-3 py-1 text-sm", onlyOpportunities === o.on ? "bg-surface font-medium shadow-sm" : "text-muted-foreground hover:text-foreground")}
            >
              {o.label}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted-foreground">Score 0–100: how much help with Knowledge would gain them. Opportunities are 20 or more.</span>
      </div>
      {shown.length === 0 && <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No customers match.</p>}
      <ul className="grid gap-3 lg:grid-cols-2">
        {shown.map((c) => (
          <li key={c.tenantId} className="space-y-3 rounded-lg border border-border bg-surface p-4" data-testid="opportunity">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <Link to="/console/businesses/$tenantId" params={{ tenantId: c.tenantId }} className="font-medium hover:text-primary hover:underline">
                  {c.name}
                </Link>
                <div className="text-xs text-muted-foreground">
                  {industryName(c.industry)} · {c.language} · {c.stage ?? "—"}
                </div>
              </div>
              <div className="text-right">
                <Badge tone={scoreTone(c.score)} data-testid="opportunity-score">
                  {c.score}
                </Badge>
                <div className="mt-1 h-1 w-16 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <div className={cn("h-full", c.score >= 50 ? "bg-warn" : "bg-primary")} style={{ width: `${c.score}%` }} />
                </div>
              </div>
            </div>
            <dl className="grid grid-cols-4 gap-2 text-center">
              {[
                ["Calls", c.calls],
                ["Unanswered", `${pct(c.callsUnanswered, c.calls)}%`],
                ["Open topics", c.openTopics],
                ["Answers", c.faqs],
              ].map(([label, value]) => (
                <div key={label} className="rounded-md bg-canvas px-2 py-1.5">
                  <dt className="text-[11px] text-muted-foreground">{label}</dt>
                  <dd className="text-sm font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            {c.signals.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {c.signals.map((s) => (
                  <Badge key={s.key} tone="neutral" title={`+${s.weight}`}>
                    {s.label}
                  </Badge>
                ))}
              </div>
            )}
            {c.pitch.length > 0 && (
              <div className="rounded-md border border-primary/20 bg-primary-soft p-3">
                <div className="mb-1 text-xs font-semibold text-primary">Suggested pitch</div>
                <ul className="list-disc space-y-0.5 pl-4 text-sm">
                  {c.pitch.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
