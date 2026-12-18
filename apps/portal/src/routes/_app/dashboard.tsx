import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { DASHBOARD_WIDGET_KEYS, PRESET_WIDGETS, type DashboardConfig, type DashboardHighlight, type DashboardPreset, type DashboardWidgetKey } from "@vap/context";
import { ArrowDown, ArrowRight, ArrowUp, Bell, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { useState } from "react";
import { GettingStarted } from "../../components/onboarding/checklist";
import { ScoreBadge } from "../../components/score";
import { canAny } from "../../components/shell/nav";
import { StatusBadge } from "../../components/status-badge";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import { toast } from "../../components/ui/toaster";
import { useRegisterScreenContext } from "../../lib/assistant-context";
import { fmt } from "../../lib/i18n";
import { useLiveInvalidation } from "../../lib/live";
import { cn } from "../../lib/utils";
import { callsMessages as cm } from "../../messages/calls";
import { dashboardMessages as m } from "../../messages/dashboard";
import { inboxMessages as im } from "../../messages/inbox";
import { getDashboard, getOnboarding, saveDashboardConfig } from "../../server/fns";

/** Configurable per-business dashboard: onboarding notifications + widgets ordered per client. */
export const Route = createFileRoute("/_app/dashboard")({
  beforeLoad: ({ context }) => {
    if (!canAny(context.shell, ["calls:read"])) throw notFound();
  },
  component: ClientDashboard,
});

type DashboardData = NonNullable<Awaited<ReturnType<typeof getDashboard>>>;

function OnboardingWidget({ tenantId }: { tenantId: string | undefined }) {
  const onboarding = useQuery({ queryKey: ["onboarding", tenantId], queryFn: () => getOnboarding(), refetchInterval: 30_000 });
  const ob = onboarding.data;
  if (!ob || ob.tenantId !== tenantId) return null;
  return (
    <div className="space-y-3" data-testid="dashboard-onboarding">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-4 py-2.5 text-sm">
        <div className="flex items-center gap-2 font-medium">
          <Bell className="size-4 shrink-0 text-primary" aria-hidden />
          <span>{m.onboardingNotice(ob.done, ob.total)}</span>
        </div>
        {ob.can.knowledge && (
          <Link to="/setup" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            {m.onboardingAction}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        )}
      </div>
      <GettingStarted tenantId={tenantId} />
    </div>
  );
}

function KpisWidget({ d }: { d: DashboardData }) {
  const items: Array<{ key: string; label: string; value: string; to?: string; accent?: string }> = [];
  if (d.kpis.liveNow !== null) {
    items.push({ key: "live", label: m.kpis.liveNow, value: fmt.number(d.kpis.liveNow), to: "/calls", accent: d.kpis.liveNow > 0 ? "text-live" : undefined });
  }
  if (d.kpis.callsToday !== null) {
    items.push({ key: "today", label: m.kpis.callsToday, value: fmt.number(d.kpis.callsToday), to: "/calls" });
  }
  if (d.kpis.openFollowUps !== null) {
    items.push({ key: "followUps", label: m.kpis.openFollowUps, value: fmt.number(d.kpis.openFollowUps), to: "/follow-ups", accent: d.kpis.openFollowUps > 0 ? "text-warn" : undefined });
  }
  if (d.kpis.openQuestions !== null) {
    items.push({ key: "questions", label: m.kpis.openQuestions, value: fmt.number(d.kpis.openQuestions), to: "/context/questions" });
  }
  if (d.kpis.avgScore30d !== null) {
    items.push({ key: "score", label: m.kpis.avgScore, value: `${d.kpis.avgScore30d}/100`, to: "/calls" });
  }
  if (!items.length) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" data-testid="dashboard-kpis">
      {items.map((item) => {
        const inner = (
          <Card className="p-4 transition-colors hover:bg-muted/40">
            <div className="text-xs text-muted-foreground">{item.label}</div>
            <div className={cn("mt-1 text-2xl font-semibold tabular-nums", item.accent)}>{item.value}</div>
          </Card>
        );
        return item.to ? (
          <Link key={item.key} to={item.to} className="block">
            {inner}
          </Link>
        ) : (
          <div key={item.key}>{inner}</div>
        );
      })}
    </div>
  );
}

function HighlightsWidget({ config }: { config: DashboardConfig }) {
  const items = config.focusItems ?? [];
  return (
    <Card className="space-y-3 p-4" data-testid="dashboard-highlights">
      <h2 className="text-base font-semibold">{config.focusTitle || m.widgets.highlights.title}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{m.empty.highlights}</p>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {items.map((item, idx) => (
            <div key={`${item.label}-${idx}`} className="rounded-md border border-border bg-muted/20 p-3">
              <div className="text-sm font-medium">{item.label}</div>
              <p className="mt-0.5 text-xs text-muted-foreground">{item.detail}</p>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function RecentCallsWidget({ d }: { d: DashboardData }) {
  if (!d.can.calls) return null;
  return (
    <Card className="space-y-3 p-4" data-testid="dashboard-recent-calls">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{m.widgets.recent_calls.title}</h2>
        <Link to="/calls" className="text-xs font-medium text-primary hover:underline">
          {m.links.allCalls}
        </Link>
      </div>
      {d.recentCalls.length === 0 ? (
        <p className="text-sm text-muted-foreground">{m.empty.recentCalls}</p>
      ) : (
        <ul className="divide-y divide-border">
          {d.recentCalls.map((c) => (
            <li key={c.id}>
              <Link to="/calls/$callId" params={{ callId: c.id }} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm hover:bg-muted/30">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{c.topic ?? cm.noTopic}</div>
                  <div className="text-xs text-muted-foreground">
                    {c.callerMasked ?? cm.unknownCaller} · {fmt.dateTime(c.startedAt)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {c.score !== null && <ScoreBadge score={c.score} />}
                  <StatusBadge status={c.status} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function FollowUpsWidget({ d }: { d: DashboardData }) {
  if (!d.can.followUps) return null;
  return (
    <Card className="space-y-3 p-4" data-testid="dashboard-follow-ups">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{m.widgets.follow_ups.title}</h2>
        <Link to="/follow-ups" className="text-xs font-medium text-primary hover:underline">
          {m.links.allFollowUps}
        </Link>
      </div>
      {d.openFollowUps.length === 0 ? (
        <p className="text-sm text-muted-foreground">{m.empty.followUps}</p>
      ) : (
        <ul className="divide-y divide-border">
          {d.openFollowUps.map((f) => (
            <li key={f.id}>
              <Link to="/calls/$callId" params={{ callId: f.id }} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm hover:bg-muted/30">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{f.topic ?? cm.noTopic}</div>
                  <div className="text-xs text-muted-foreground">
                    {f.callerMasked ?? cm.unknownCaller}
                    {f.assignee ? ` · ${f.assignee}` : ""}
                  </div>
                </div>
                <span className="rounded bg-muted px-2 py-0.5 text-xs">{im.followUp[f.followUp as keyof typeof im.followUp] ?? f.followUp}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function QuestionsWidget({ d }: { d: DashboardData }) {
  if (!d.can.gaps) return null;
  return (
    <Card className="space-y-3 p-4" data-testid="dashboard-questions">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{m.widgets.caller_questions.title}</h2>
        <Link to="/context/questions" className="text-xs font-medium text-primary hover:underline">
          {m.links.answerQuestions}
        </Link>
      </div>
      {d.openQuestions.length === 0 ? (
        <p className="text-sm text-muted-foreground">{m.empty.questions}</p>
      ) : (
        <ul className="space-y-2 text-sm">
          {d.openQuestions.map((q) => (
            <li key={q.question} className="flex items-start justify-between gap-3">
              <span className="min-w-0 flex-1">{q.question}</span>
              <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums">{q.count}×</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function UsageWidget({ d }: { d: DashboardData }) {
  if (!d.can.usage) return null;
  const u = d.usage;
  const pct = u && u.includedMinutes > 0 ? Math.min(100, Math.round((u.usedMinutes / u.includedMinutes) * 100)) : 0;
  return (
    <Card className="space-y-3 p-4" data-testid="dashboard-usage">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{m.widgets.usage.title}</h2>
        <Link to="/usage" className="text-xs font-medium text-primary hover:underline">
          {m.links.usageDetails}
        </Link>
      </div>
      {!u ? (
        <p className="text-sm text-muted-foreground">{m.usageCard.noPlan}</p>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <span className="font-medium tabular-nums">{m.usageCard.minutesOf(u.usedMinutes, u.includedMinutes)}</span>
            {u.extraMinutes > 0 && <span className="text-xs text-warn tabular-nums">{m.usageCard.extra(u.extraMinutes)}</span>}
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className={cn("h-full rounded-full", pct >= 100 ? "bg-live" : pct >= 80 ? "bg-warn" : "bg-primary")} style={{ width: `${pct}%` }} />
          </div>
          <div className="text-xs text-muted-foreground">{m.usageCard.resets(fmt.date(u.periodEnd))}</div>
        </div>
      )}
    </Card>
  );
}

function AgentStatusWidget({ d }: { d: DashboardData }) {
  const a = d.agentStatus;
  if (!a) return null;
  const langLabel = a.language === "en-US" ? m.agent.enOnly : a.englishOnRequest ? m.agent.bilingual : m.agent.esOnly;
  return (
    <Card className="space-y-3 p-4" data-testid="dashboard-agent-status">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{m.widgets.agent_status.title}</h2>
        <Link to="/context" className="text-xs font-medium text-primary hover:underline">
          {m.links.editKnowledge}
        </Link>
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        <span className={cn("rounded-full px-2.5 py-1 font-medium", a.publishedVersion ? "bg-ok/15 text-ok" : "bg-warn/15 text-warn")}>
          {a.publishedVersion ? m.agent.published(a.publishedVersion) : m.agent.notPublished}
        </span>
        {a.hasDraft && <span className="rounded-full bg-muted px-2.5 py-1 text-muted-foreground">{m.agent.draftPending}</span>}
        <span className="rounded-full bg-muted px-2.5 py-1">{langLabel}</span>
        <span className="rounded-full bg-muted px-2.5 py-1">{m.agent.faqs(a.faqCount)}</span>
      </div>
      <div className="text-xs text-muted-foreground">
        {a.activeNumbers.length > 0 ? a.activeNumbers.join(" · ") : m.agent.noNumber}
      </div>
    </Card>
  );
}

function CustomizeDialog({
  open,
  onOpenChange,
  initial,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initial: DashboardConfig;
  onSaved: () => Promise<void>;
}) {
  const [preset, setPreset] = useState<DashboardPreset>(initial.preset);
  // Keep every widget in a single ordered list + enabled set so toggling preserves intuitive order.
  const [order, setOrder] = useState<DashboardWidgetKey[]>(() => [
    ...initial.widgets,
    ...DASHBOARD_WIDGET_KEYS.filter((k) => !initial.widgets.includes(k)),
  ]);
  const [enabled, setEnabled] = useState<Set<DashboardWidgetKey>>(() => new Set(initial.widgets));
  const [focusTitle, setFocusTitle] = useState(initial.focusTitle ?? "");
  const [focusItems, setFocusItems] = useState<DashboardHighlight[]>(initial.focusItems ?? []);
  const [busy, setBusy] = useState(false);

  const applyPreset = (p: Exclude<DashboardPreset, "custom">) => {
    const list = [...PRESET_WIDGETS[p]];
    setPreset(p);
    setOrder([...list, ...DASHBOARD_WIDGET_KEYS.filter((k) => !list.includes(k))]);
    setEnabled(new Set(list));
  };

  const toggle = (k: DashboardWidgetKey, on: boolean) => {
    setPreset("custom");
    setEnabled((prev) => {
      const next = new Set(prev);
      if (on) next.add(k);
      else if (next.size > 1) next.delete(k);
      return next;
    });
  };

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= order.length) return;
    setPreset("custom");
    setOrder((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item!);
      return next;
    });
  };

  const save = async () => {
    const widgets = order.filter((k) => enabled.has(k));
    if (widgets.length === 0) return;
    setBusy(true);
    try {
      const cleanItems = focusItems.map((i) => ({ label: i.label.trim(), detail: i.detail.trim() })).filter((i) => i.label && i.detail);
      await saveDashboardConfig({
        data: {
          preset,
          widgets,
          focusTitle: focusTitle.trim() || undefined,
          focusItems: cleanItems.length ? cleanItems : undefined,
        },
      });
      toast.success(m.dialog.saved);
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save dashboard");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
        <DialogTitle>{m.dialog.title}</DialogTitle>
        <DialogDescription>{m.dialog.description}</DialogDescription>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label>{m.dialog.presetLabel}</Label>
            <div className="flex flex-wrap gap-2">
              {(["default", "hotel", "service"] as const).map((p) => (
                <Button key={p} type="button" size="sm" variant={preset === p ? "default" : "secondary"} onClick={() => applyPreset(p)}>
                  {m.presets[p]}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>{m.dialog.widgetsLabel}</Label>
            <ul className="divide-y divide-border rounded-md border border-border">
              {order.map((k, idx) => (
                <li key={k} className="flex items-center gap-2 px-3 py-2">
                  <Switch checked={enabled.has(k)} onCheckedChange={(v) => toggle(k, v)} aria-label={m.widgets[k].title} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">{m.widgets[k].title}</div>
                    <div className="text-xs text-muted-foreground">{m.widgets[k].desc}</div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button type="button" size="icon" variant="ghost" disabled={idx === 0} onClick={() => move(idx, -1)} aria-label={m.dialog.moveUp}>
                      <ArrowUp className="size-3.5" />
                    </Button>
                    <Button type="button" size="icon" variant="ghost" disabled={idx === order.length - 1} onClick={() => move(idx, 1)} aria-label={m.dialog.moveDown}>
                      <ArrowDown className="size-3.5" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex items-center justify-between gap-2">
              <Label>{m.dialog.focusSection}</Label>
              {focusItems.length < 6 && (
                <Button type="button" size="sm" variant="secondary" onClick={() => setFocusItems([...focusItems, { label: "", detail: "" }])}>
                  <Plus className="mr-1 size-3.5" />
                  {m.dialog.addItem}
                </Button>
              )}
            </div>
            <Input value={focusTitle} onChange={(e) => setFocusTitle(e.target.value)} placeholder={m.dialog.focusTitlePlaceholder} aria-label={m.dialog.focusTitle} />
            {focusItems.map((item, idx) => (
              <div key={idx} className="flex flex-col gap-1.5 rounded-md border border-border p-2 sm:flex-row sm:items-center">
                <Input
                  value={item.label}
                  onChange={(e) => setFocusItems(focusItems.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))}
                  placeholder={m.dialog.itemLabel}
                  className="sm:w-36"
                />
                <Input
                  value={item.detail}
                  onChange={(e) => setFocusItems(focusItems.map((x, i) => (i === idx ? { ...x, detail: e.target.value } : x)))}
                  placeholder={m.dialog.itemDetail}
                  className="flex-1"
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() => setFocusItems(focusItems.filter((_, i) => i !== idx))}
                  aria-label={m.dialog.remove}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            {m.dialog.cancel}
          </Button>
          <Button type="button" disabled={busy} onClick={() => void save()}>
            {m.dialog.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ClientDashboard() {
  useLiveInvalidation();
  const { shell } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);

  const query = useQuery({
    queryKey: ["dashboard", shell.active?.tenantId],
    queryFn: () => getDashboard(),
    refetchInterval: 30_000,
  });

  const d = query.data;
  useRegisterScreenContext(
    d
      ? {
          layout: "configurable-widget-grid",
          preset: d.config.preset,
          visibleWidgets: d.config.widgets,
          summary: {
            business: d.tenant.name,
            liveNow: d.kpis.liveNow,
            callsToday: d.kpis.callsToday,
            openFollowUps: d.kpis.openFollowUps,
            openQuestions: d.kpis.openQuestions,
            publishedVersion: d.agentStatus?.publishedVersion ?? null,
            faqCount: d.agentStatus?.faqCount ?? null,
          },
          visibleActions: d.can.customize
            ? ["switch-preset", "reorder-widgets", "edit-highlights", "open-calls", "open-follow-ups"]
            : ["inspect-kpis", "open-calls"],
        }
      : null,
    [d],
  );

  if (query.isLoading) return <p className="text-sm text-muted-foreground">{m.loading}</p>;
  if (query.isError) {
    return (
      <Card className="p-4 text-sm text-live" role="alert">
        {query.error instanceof Error ? query.error.message : "Could not load dashboard."}
      </Card>
    );
  }
  if (!d) return null;

  const renderWidget = (key: DashboardWidgetKey) => {
    switch (key) {
      case "onboarding":
        return <OnboardingWidget key={key} tenantId={d.tenant.id} />;
      case "kpis":
        return <KpisWidget key={key} d={d} />;
      case "highlights":
        return <HighlightsWidget key={key} config={d.config} />;
      case "recent_calls":
        return <RecentCallsWidget key={key} d={d} />;
      case "follow_ups":
        return <FollowUpsWidget key={key} d={d} />;
      case "caller_questions":
        return <QuestionsWidget key={key} d={d} />;
      case "usage":
        return <UsageWidget key={key} d={d} />;
      case "agent_status":
        return <AgentStatusWidget key={key} d={d} />;
    }
  };

  return (
    <section className="max-w-5xl space-y-5" data-testid="client-dashboard">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{m.title}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">{m.subtitle(d.tenant.name)}</p>
        </div>
        {d.can.customize && (
          <Button variant="secondary" size="sm" onClick={() => setEditing(true)} data-testid="customize-dashboard">
            <SlidersHorizontal className="mr-1.5 size-3.5" aria-hidden />
            {m.customize}
          </Button>
        )}
      </div>

      <div className="space-y-4">{d.config.widgets.map(renderWidget)}</div>

      {editing && (
        <CustomizeDialog
          open={editing}
          onOpenChange={setEditing}
          initial={d.config}
          onSaved={async () => {
            await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
          }}
        />
      )}
    </section>
  );
}
