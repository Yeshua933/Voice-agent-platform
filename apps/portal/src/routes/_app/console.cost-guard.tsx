import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SettingsSection } from "../../components/patterns/settings";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Checkbox, Switch } from "../../components/ui/switch";
import { toast } from "../../components/ui/toaster";
import { formatUsd } from "../../lib/money";
import { cn } from "../../lib/utils";
import { costGuardMessages as m } from "../../messages/console";
import { acknowledgeCostAlert, getCostGuard, saveCostGuardSettings, setProviderLimitCheck } from "../../server/fns";

/** Cost guard (billing plan B0): the platform's own spend against budget, and the limits that stop surprises. */
const MINUTE_ALERTS = new Set(["extra_limit", "usage_held"]);

export const Route = createFileRoute("/_app/console/cost-guard")({
  component: CostGuard,
});

type Data = Awaited<ReturnType<typeof getCostGuard>>;
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

function Meter({ label, spent, limit }: { label: string; spent: number; limit: number }) {
  const pct = limit > 0 ? Math.min(100, (spent / limit) * 100) : 0;
  const tone = pct >= 100 ? "bg-live" : pct >= 80 ? "bg-warn" : "bg-primary";
  return (
    <Card className="space-y-2 p-4" data-testid="spend-meter">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="flex items-baseline gap-2">
        <span className="text-2xl font-semibold tabular-nums">{formatUsd(spent.toFixed(6))}</span>
        <span className="text-sm text-muted-foreground">{limit > 0 ? m.of(formatUsd(limit.toFixed(2))) : m.noLimit}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className={cn("h-full rounded-full", tone)} style={{ width: `${pct}%` }} />
      </div>
    </Card>
  );
}

function CostGuard() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["console", "cost-guard"], queryFn: () => getCostGuard(), refetchInterval: 30_000 });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["console"] });
  const data = query.data;
  if (!data) return <p className="text-muted-foreground">…</p>;
  return (
    <section className="max-w-5xl space-y-6" data-testid="cost-guard">
      <div>
        <h1 className="text-xl font-semibold">{m.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{m.intro}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Meter label={m.today} spent={data.spend.dayUsd} limit={data.settings.dailyBudgetUsd} />
        <Meter label={m.month} spent={data.spend.monthUsd} limit={data.settings.monthlyBudgetUsd} />
      </div>
      <p className="text-sm text-muted-foreground">{data.settings.stopNewCallsAtBudget ? m.stopOn : m.stopOff}</p>
      <Alerts data={data} onChanged={refresh} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Limits data={data} onSaved={refresh} />
        <div className="space-y-6">
          <SettingsSection title={m.businesses} description={m.alertAt(formatUsd(data.settings.businessMonthlyAlertUsd.toFixed(2)))}>
            <ul className="divide-y divide-border text-sm">
              {data.businesses.map((b) => (
                <li key={b.tenantId} className="flex items-center justify-between py-2">
                  <Link to="/console/businesses/$tenantId" params={{ tenantId: b.tenantId }} className="hover:text-primary hover:underline">
                    {b.name}
                  </Link>
                  <span className={cn("tabular-nums", b.monthUsd >= data.settings.businessMonthlyAlertUsd && data.settings.businessMonthlyAlertUsd > 0 && "font-medium text-live")}>{formatUsd(b.monthUsd.toFixed(6))}</span>
                </li>
              ))}
            </ul>
          </SettingsSection>
          <Providers data={data} onChanged={refresh} />
        </div>
      </div>
      <SettingsSection title={m.events}>
        {data.events.length === 0 ? (
          <p className="text-sm text-muted-foreground">{m.noEvents}</p>
        ) : (
          <ul className="divide-y divide-border text-sm" data-testid="guard-events">
            {data.events.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-3 py-2">
                <span className="w-40 shrink-0 text-muted-foreground">{when(e.at)}</span>
                <span className="flex-1">{m.eventText[e.kind] ?? e.kind}</span>
                {e.openaiCallId && <code className="text-xs text-muted-foreground">{e.openaiCallId}</code>}
              </li>
            ))}
          </ul>
        )}
      </SettingsSection>
    </section>
  );
}

function Alerts({ data, onChanged }: { data: Data; onChanged: () => Promise<void> }) {
  return (
    <SettingsSection title={m.alerts}>
      {data.alerts.length === 0 ? (
        <p className="text-sm text-muted-foreground">{m.noAlerts}</p>
      ) : (
        <ul className="divide-y divide-border text-sm" data-testid="cost-alerts">
          {data.alerts.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 py-2" data-testid="cost-alert">
              <Badge tone={a.thresholdPct >= 100 ? "live" : a.thresholdPct >= 80 ? "warn" : "info"}>{a.thresholdPct}%</Badge>
              <span className="min-w-0 flex-1">{(m.alertText[a.kind] ?? (() => a.kind))(
                  a.thresholdPct,
                  // Minute alerts (B6) carry minutes, not dollars, in the amount columns.
                  MINUTE_ALERTS.has(a.kind) ? String(Number(a.spentUsd)) : formatUsd(a.spentUsd),
                  MINUTE_ALERTS.has(a.kind) ? String(Number(a.limitUsd)) : formatUsd(a.limitUsd),
                  a.period,
                )}</span>
              {a.acknowledgedBy ? (
                <span className="text-xs text-muted-foreground">{m.seenBy(a.acknowledgedBy)}</span>
              ) : (
                data.canEdit && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      await acknowledgeCostAlert({ data: { id: a.id } });
                      await onChanged();
                    }}
                  >
                    {m.acknowledge}
                  </Button>
                )
              )}
            </li>
          ))}
        </ul>
      )}
    </SettingsSection>
  );
}

function Limits({ data, onSaved }: { data: Data; onSaved: () => Promise<void> }) {
  const [values, setValues] = useState(data.settings);
  const [busy, setBusy] = useState(false);
  useEffect(() => setValues(data.settings), [data.settings]);
  const dirty = JSON.stringify(values) !== JSON.stringify(data.settings);
  const numberField = (key: Exclude<keyof Data["settings"], "stopNewCallsAtBudget">) => (
    <div className="space-y-1.5" key={key}>
      <Label htmlFor={`cg-${key}`}>{m.fields[key]}</Label>
      <Input id={`cg-${key}`} type="number" min={0} step="any" className="w-full" value={values[key]} disabled={!data.canEdit} onChange={(e) => setValues({ ...values, [key]: Number(e.target.value) })} />
    </div>
  );
  return (
    <SettingsSection
      title={m.settings}
      description={m.settingsHelp}
      testId="cost-limits"
      footer={
        data.canEdit && (
          <Button
            disabled={!dirty || busy}
            onClick={async () => {
              setBusy(true);
              try {
                await saveCostGuardSettings({ data: values });
                toast.success(m.saved);
                await onSaved();
              } catch (e) {
                toast.error((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {m.save}
          </Button>
        )
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {numberField("dailyBudgetUsd")}
        {numberField("monthlyBudgetUsd")}
        <label className="flex items-center gap-3 sm:col-span-2">
          <Switch checked={values.stopNewCallsAtBudget} disabled={!data.canEdit} onCheckedChange={(v) => setValues({ ...values, stopNewCallsAtBudget: v })} aria-label={m.fields.stopNewCallsAtBudget} />
          <span className="text-sm">{m.fields.stopNewCallsAtBudget}</span>
        </label>
        {numberField("maxCallMinutes")}
        {numberField("businessMonthlyAlertUsd")}
        {numberField("repeatCallerLimit")}
        {numberField("repeatCallerWindowMinutes")}
      </div>
    </SettingsSection>
  );
}

function Providers({ data, onChanged }: { data: Data; onChanged: () => Promise<void> }) {
  return (
    <SettingsSection title={m.providers} description={m.providersHelp} testId="provider-checks">
      <ul className="space-y-3">
        {Object.entries(m.providerChecks).map(([key, c]) => {
          const done = data.providerChecks[key];
          return (
            <li key={key} className="flex items-start gap-3">
              <Checkbox
                className="mt-0.5"
                checked={Boolean(done)}
                disabled={!data.canEdit}
                aria-label={c.label}
                onCheckedChange={async (v) => {
                  await setProviderLimitCheck({ data: { key: key as "openai_budget", confirmed: v === true } });
                  await onChanged();
                }}
              />
              <div className="text-sm">
                <div className="font-medium">{c.label}</div>
                <div className="text-xs text-muted-foreground">{done ? m.confirmedBy(done.by, when(done.at)) : c.help}</div>
              </div>
            </li>
          );
        })}
      </ul>
    </SettingsSection>
  );
}
