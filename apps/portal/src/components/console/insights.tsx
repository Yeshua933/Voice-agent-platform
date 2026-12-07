// Knowledge insights (console plan C1): shared pieces for the Insights tabs. The console stays in English.
import { useQuery } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { getKnowledgeInsights } from "../../server/fns";

export type Insights = Awaited<ReturnType<typeof getKnowledgeInsights>>;

/** The insights for the range in the address (?days=7|30|90), fetched once for every tab. */
export function useInsights() {
  const { days } = useSearch({ from: "/_app/console/insights" });
  return useQuery({ queryKey: ["console", "insights", days], queryFn: () => getKnowledgeInsights({ data: { days } }) });
}

export const KIND_NAMES: Record<string, string> = {
  price: "Prices and quotes",
  hours: "Hours and days",
  location: "Location",
  coverage: "Service area",
  appointment: "Appointments and availability",
  payment: "Payment",
  safety: "Safety",
  other: "Other questions",
};

export const INDUSTRY_NAMES: Record<string, string> = { pest_control: "Pest control", plumbing: "Plumbing", cleaning: "Cleaning", other: "Other", unset: "Not set" };
export const industryName = (k: string | null) => (k ? (INDUSTRY_NAMES[k] ?? k.replace(/_/g, " ")) : "Not set");

export const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

/** One headline number with a short label and an optional note under it. */
export function Stat({ label, value, note, tone }: { label: string; value: ReactNode; note?: string; tone?: "warn" | "ok" }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-4" data-testid="insight-stat">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className={cn("mt-1 text-2xl font-semibold tabular-nums", tone === "warn" && "text-warn", tone === "ok" && "text-ok")}>{value}</div>
      {note && <div className="mt-0.5 text-xs text-muted-foreground">{note}</div>}
    </div>
  );
}

/** A thin horizontal bar for a share (0–100), with its number beside it. */
export function ShareBar({ value, tone = "primary" }: { value: number; tone?: "primary" | "warn" }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className={cn("h-full rounded-full", tone === "warn" ? "bg-warn" : "bg-primary")} style={{ width: `${Math.min(100, value)}%` }} />
      </div>
      <span className="text-xs tabular-nums">{value}%</span>
    </div>
  );
}

export function Panel({ title, help, action, children, testId }: { title: string; help?: string; action?: ReactNode; children: ReactNode; testId?: string }) {
  return (
    <section className="rounded-lg border border-border bg-surface" data-testid={testId}>
      <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold">{title}</h2>
          {help && <p className="mt-0.5 text-xs text-muted-foreground">{help}</p>}
        </div>
        {action}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}
