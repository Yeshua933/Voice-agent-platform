import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import { canAny } from "../../components/shell/nav";
import { Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ColumnsMenu, DataList, FilterChips, ViewTabs, arrangeColumns, type ColumnDef, type ColumnPrefs, type FilterChip } from "../../components/patterns/data-list";
import { ScoreBadge } from "../../components/score";
import { StatusBadge } from "../../components/status-badge";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "../../components/ui/dialog";
import { Input, Select } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { useLiveInvalidation } from "../../lib/live";
import { formatUsd } from "../../lib/money";
import { formatDuration, useElapsed } from "../../lib/time";
import { useStored } from "../../lib/use-stored";
import { cn } from "../../lib/utils";
import { callsMessages as cm } from "../../messages/calls";
import { inboxMessages as m } from "../../messages/inbox";
import { getCalls, type CallFiltersInput } from "../../server/fns";
import { currentLocale } from "../../lib/i18n";
import { GettingStarted } from "../../components/onboarding/checklist";

/** Calls list (P5 list pattern): built-in and saved views, filter chips, columns, live updates. */
export const Route = createFileRoute("/_app/calls/")({
  beforeLoad: ({ context }) => {
    if (!canAny(context.shell, ["calls:read"])) throw notFound();
  },
  component: CallsList,
});

type CallRow = Awaited<ReturnType<typeof getCalls>>[number];
type ViewId = NonNullable<CallFiltersInput["view"]>;
interface SavedView {
  id: string;
  name: string;
  search: CallFiltersInput;
}

const BUILT_IN: ViewId[] = ["all", "live", "today", "follow_up", "low_score"];
const EMPTY = (): Record<ViewId, string> => ({ all: m.emptyAll, live: m.emptyLive, today: m.emptyToday, follow_up: m.emptyFollowUp, low_score: m.emptyLowScore });
const same = (a: CallFiltersInput, b: CallFiltersInput) => JSON.stringify(normal(a)) === JSON.stringify(normal(b));
const normal = (s: CallFiltersInput) => ({ view: s.view ?? "all", status: s.status ?? null, from: s.from ?? null, to: s.to ?? null, q: s.q || null });

function Duration({ call }: { call: CallRow }) {
  const live = call.status === "live" || call.status === "ringing";
  const end = call.durationSeconds === null ? null : new Date(new Date(call.startedAt).getTime() + call.durationSeconds * 1000).toISOString();
  return <span className="tabular-nums">{formatDuration(useElapsed(call.startedAt, end, live))}</span>;
}

function CallsList() {
  useLiveInvalidation();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { shell } = Route.useRouteContext();
  const view: ViewId = search.view ?? "all";
  const [q, setQ] = useState(search.q ?? "");
  const [saving, setSaving] = useState(false);
  const [viewName, setViewName] = useState("");
  const [savedViews, setSavedViews] = useStored<SavedView[]>(`vap-calls-views:${shell.email}`, []);
  const [prefs, setPrefs] = useStored<ColumnPrefs>(`vap-calls-columns:${shell.email}`, { order: [], hidden: [] });

  useEffect(() => setQ(search.q ?? ""), [search.q]);
  useEffect(() => {
    const t = setTimeout(() => {
      if ((search.q ?? "") !== q) void navigate({ search: (s) => ({ ...s, q: q || undefined }), replace: true });
    }, 300);
    return () => clearTimeout(t);
  }, [q, search.q, navigate]);

  const setSearch = (patch: Partial<CallFiltersInput>) => void navigate({ search: (s) => ({ ...s, ...patch }) });
  const calls = useQuery({
    queryKey: ["calls", shell.active?.tenantId, normal(search)],
    queryFn: () => getCalls({ data: search }),
    placeholderData: keepPreviousData,
  });

  const showScore = Boolean(shell.features.scoring);
  const showFollowUp = Boolean(shell.features.follow_ups);
  const showCost = Boolean(shell.active?.permissions.includes("calls:read_cost"));
  const columns = useMemo<ColumnDef<CallRow>[]>(() => {
    const c = m.columns;
    const all: Array<ColumnDef<CallRow> | false> = [
      { id: "caller", label: c.caller, width: "minmax(7rem,1fr)", phone: "title", locked: true, cell: (r) => r.callerMasked ?? cm.unknownCaller },
      { id: "topic", label: c.topic, width: "minmax(0,2.5fr)", phone: "sub", cell: (r) => r.topic ?? <span className="text-muted-foreground">{cm.noTopic}</span> },
      { id: "status", label: c.status, width: "7rem", phone: "end", cell: (r) => <StatusBadge status={r.status} /> },
      showScore && { id: "score", label: c.score, width: "4.5rem", cell: (r) => (r.score !== null ? <ScoreBadge score={r.score} /> : <span className="text-muted-foreground">—</span>) },
      showFollowUp && { id: "followUp", label: c.followUp, width: "7.5rem", cell: (r) => (r.followUp === "none" ? <span className="text-muted-foreground">—</span> : m.followUp[r.followUp]) },
      { id: "duration", label: c.duration, width: "5rem", align: "right", cell: (r) => <Duration call={r} /> },
      { id: "started", label: c.started, width: "9.5rem", cell: (r) => new Date(r.startedAt).toLocaleString(currentLocale(), { dateStyle: "medium", timeStyle: "short" }) },
      showCost && {
        id: "cost",
        label: c.cost,
        width: "5.5rem",
        align: "right",
        cell: (r) =>
          r.cost && (
            <span className="tabular-nums" data-testid="card-cost" title={m.cost.title}>
              {formatUsd(r.cost.totalUsd, r.cost.basis === "estimated")}
            </span>
          ),
      },
    ];
    return all.filter((x): x is ColumnDef<CallRow> => Boolean(x));
  }, [showScore, showFollowUp, showCost]);

  const views = [
    ...BUILT_IN.filter((v) => (v !== "follow_up" || showFollowUp) && (v !== "low_score" || showScore)).map((v) => ({
      id: v,
      label: m.views[v]!,
      // A saved view that matches the current search is the active tab instead.
      active: view === v && !savedViews.some((s) => same(s.search, search)),
      onSelect: () => void navigate({ search: v === "all" ? {} : { view: v } }),
    })),
    ...savedViews.map((s) => ({
      id: s.id,
      label: s.name,
      active: same(s.search, search),
      onSelect: () => void navigate({ search: s.search }),
      onRemove: () => setSavedViews(savedViews.filter((x) => x.id !== s.id)),
    })),
  ];

  const chips: FilterChip[] = [];
  if (search.q) chips.push({ id: "q", label: m.chips.search(search.q), onClear: () => setSearch({ q: undefined }) });
  if (search.status) chips.push({ id: "status", label: m.chips.status(cm.status[search.status] ?? search.status), onClear: () => setSearch({ status: undefined }) });
  if (search.from) chips.push({ id: "from", label: m.chips.from(search.from), onClear: () => setSearch({ from: undefined }) });
  if (search.to) chips.push({ id: "to", label: m.chips.to(search.to), onClear: () => setSearch({ to: undefined }) });

  const save = () => {
    const name = viewName.trim();
    if (!name) return;
    setSavedViews([...savedViews, { id: `v${Date.now()}`, name, search }]);
    setSaving(false);
    setViewName("");
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">{m.title}</h1>
        {calls.data && <span className="text-sm text-muted-foreground">{cm.count(calls.data.length)}</span>}
      </div>

      <GettingStarted tenantId={shell.active?.tenantId} />

      <ViewTabs views={views} onSave={() => setSaving(true)} saveLabel={m.saveView} removeLabel={m.removeView} />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={cm.filters.searchPlaceholder} className="w-full pl-8" data-testid="filter-search" aria-label={cm.filters.search} />
        </div>
        <Select value={search.status ?? ""} onChange={(e) => setSearch({ status: (e.target.value || undefined) as CallFiltersInput["status"] })} data-testid="filter-status" aria-label={cm.filters.status} className="h-9">
          <option value="">{`${cm.filters.status}: ${cm.status.all}`}</option>
          {["live", "ended", "ringing", "failed", "abandoned"].map((s) => (
            <option key={s} value={s}>
              {cm.status[s]}
            </option>
          ))}
        </Select>
        <div className="flex w-full gap-2 sm:w-auto">
          <label className="flex min-w-0 flex-1 items-center gap-1.5 text-sm text-muted-foreground">
            {cm.filters.from}
            <Input type="date" value={search.from ?? ""} onChange={(e) => setSearch({ from: e.target.value || undefined })} className="w-full min-w-0 sm:w-36" />
          </label>
          <label className="flex min-w-0 flex-1 items-center gap-1.5 text-sm text-muted-foreground">
            {cm.filters.to}
            <Input type="date" value={search.to ?? ""} onChange={(e) => setSearch({ to: e.target.value || undefined })} className="w-full min-w-0 sm:w-36" />
          </label>
        </div>
        <div className="ml-auto">
          <ColumnsMenu columns={columns} prefs={prefs} onChange={setPrefs} label={m.columnsMenu} />
        </div>
      </div>

      <FilterChips chips={chips} clearLabel={m.chips.clear} clearAllLabel={m.chips.clearAll} onClearAll={() => void navigate({ search: { view: search.view } })} />

      <div className={cn("transition-opacity", calls.isPlaceholderData && "opacity-60")} aria-busy={calls.isPlaceholderData}>
      <DataList
        columns={arrangeColumns(columns, prefs)}
        rows={calls.data}
        rowKey={(r) => r.id}
        rowLink={(r) => ({ to: "/calls/$callId", params: { callId: r.id }, search: (s: CallFiltersInput) => s })}
        empty={EMPTY()[view]}
        loading={m.loading}
        testId="call-list"
        rowTestId="call-card"
        label={m.listLabel}
      />
      </div>

      <Dialog open={saving} onOpenChange={setSaving}>
        <DialogContent>
          <DialogTitle>{m.saveViewTitle}</DialogTitle>
          <DialogDescription>{m.saveViewHint}</DialogDescription>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="view-name">{m.viewName}</Label>
              <Input id="view-name" className="w-full" value={viewName} onChange={(e) => setViewName(e.target.value)} placeholder={m.viewNamePlaceholder} autoFocus />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={!viewName.trim()}>
                {m.saveView}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
