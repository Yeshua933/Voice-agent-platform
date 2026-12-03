import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, Outlet, createFileRoute, useNavigate, useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ScoreBadge } from "../../components/score";
import { StatusBadge } from "../../components/status-badge";
import { Input, Select } from "../../components/ui/input";
import { formatUsd } from "../../lib/money";
import { formatDuration, useElapsed } from "../../lib/time";
import { cn } from "../../lib/utils";
import { callsMessages as cm } from "../../messages/calls";
import { inboxMessages as m } from "../../messages/inbox";
import { callFiltersSchema, getCalls, type CallFiltersInput } from "../../server/fns";

/**
 * Calls inbox (Option A): the call list on the left; the selected call's transcript and
 * details in the child route. On a phone the list and the call take turns.
 */
export const Route = createFileRoute("/_app/calls")({
  validateSearch: callFiltersSchema,
  component: InboxLayout,
});

type CallRow = Awaited<ReturnType<typeof getCalls>>[number];

/** Keeps every call list and open call fresh: one business-wide event stream per tab. */
function useLiveInvalidation() {
  const queryClient = useQueryClient();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refreshLists = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void queryClient.invalidateQueries({ queryKey: ["calls"] }), 250);
    };
    const source = new EventSource("/api/live");
    source.addEventListener("call", (e) => {
      const { callId, kind } = JSON.parse((e as MessageEvent).data) as { callId: string; kind: string };
      if (kind !== "line") refreshLists();
      void queryClient.invalidateQueries({ queryKey: ["call", callId] });
    });
    source.addEventListener("resync", () => void queryClient.invalidateQueries());
    source.onopen = refreshLists; // catch up after a reconnect
    return () => {
      clearTimeout(timer);
      source.close();
    };
  }, [queryClient]);
}

function InboxLayout() {
  useLiveInvalidation();
  const params = useParams({ strict: false }) as { callId?: string };
  const selected = params.callId;
  return (
    <div className="md:grid md:h-[calc(100dvh-6.5rem)] md:grid-cols-[300px_1fr] md:gap-4">
      <aside className={cn("min-h-0 md:flex md:flex-col md:border-r md:border-border md:pr-4", selected && "hidden md:flex")} aria-label={m.listLabel}>
        <CallList selected={selected} />
      </aside>
      <div className="min-h-0">
        <Outlet />
      </div>
    </div>
  );
}

function CallList({ selected }: { selected?: string }) {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { shell } = Route.useRouteContext();
  const view = search.view ?? "all";
  const [q, setQ] = useState(search.q ?? "");

  useEffect(() => {
    const t = setTimeout(() => {
      if ((search.q ?? "") !== q) void navigate({ search: (s) => ({ ...s, q: q || undefined }), replace: true });
    }, 300);
    return () => clearTimeout(t);
  }, [q, search.q, navigate]);

  const setSearch = (patch: Partial<CallFiltersInput>) => void navigate({ search: (s) => ({ ...s, ...patch }) });
  const filters = view === "all" ? search : { view };
  const calls = useQuery({
    queryKey: ["calls", shell.active?.tenantId, { ...filters, view }],
    queryFn: () => getCalls({ data: { ...filters, view } }),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <div role="tablist" className="flex gap-1 rounded-md bg-muted p-1 text-sm">
        {(["live", "today", "all"] as const).map((v) => (
          <button
            key={v}
            role="tab"
            aria-selected={view === v}
            onClick={() => setSearch({ view: v === "all" ? undefined : v })}
            className={cn("flex-1 rounded px-2 py-1", view === v ? "bg-background font-medium shadow-sm" : "text-muted-foreground")}
          >
            {m.tabs[v]}
          </button>
        ))}
      </div>

      {view === "all" && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={cm.filters.searchPlaceholder} className="min-w-0 flex-1" data-testid="filter-search" aria-label={cm.filters.search} />
            <Select
              value={search.status ?? ""}
              onChange={(e) => setSearch({ status: (e.target.value || undefined) as CallFiltersInput["status"] })}
              data-testid="filter-status"
              aria-label={cm.filters.status}
            >
              <option value="">{cm.status.all}</option>
              {["live", "ended", "ringing", "failed", "abandoned"].map((s) => (
                <option key={s} value={s}>
                  {cm.status[s]}
                </option>
              ))}
            </Select>
          </div>
          <details className="text-sm" open={Boolean(search.from || search.to)}>
            <summary className="cursor-pointer text-muted-foreground">{m.moreFilters}</summary>
            <div className="mt-2 flex gap-2">
              <label className="flex flex-1 flex-col gap-1 text-xs text-muted-foreground">
                {cm.filters.from}
                <Input type="date" value={search.from ?? ""} onChange={(e) => setSearch({ from: e.target.value || undefined })} />
              </label>
              <label className="flex flex-1 flex-col gap-1 text-xs text-muted-foreground">
                {cm.filters.to}
                <Input type="date" value={search.to ?? ""} onChange={(e) => setSearch({ to: e.target.value || undefined })} />
              </label>
            </div>
          </details>
        </div>
      )}

      <ul className="-mx-1 min-h-0 flex-1 space-y-1 overflow-y-auto px-1" data-testid="call-list">
        {calls.isLoading && <li className="text-sm text-muted-foreground">{m.loading}</li>}
        {calls.data?.length === 0 && (
          <li className="text-sm text-muted-foreground">{view === "live" ? m.emptyLive : view === "today" ? m.emptyToday : m.emptyAll}</li>
        )}
        {calls.data?.map((c) => <CallCard key={c.id} call={c} active={c.id === selected} />)}
      </ul>
    </div>
  );
}

function CallCard({ call, active }: { call: CallRow; active: boolean }) {
  const live = call.status === "live" || call.status === "ringing";
  const elapsed = useElapsed(call.startedAt, call.durationSeconds === null ? null : new Date(new Date(call.startedAt).getTime() + call.durationSeconds * 1000).toISOString(), live);
  return (
    <li>
      <Link
        to="/calls/$callId"
        params={{ callId: call.id }}
        search={(s) => s}
        className={cn("block rounded-md border border-transparent px-2 py-2 hover:bg-muted", active && "border-border bg-muted")}
        data-testid="call-card"
      >
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="font-medium">{call.callerMasked ?? cm.unknownCaller}</span>
          <span className="flex items-center gap-1">
            {call.score !== null && <ScoreBadge score={call.score} />}
            <StatusBadge status={call.status} />
          </span>
        </div>
        <div className="mt-0.5 flex justify-between gap-2 text-xs text-muted-foreground">
          <span className="truncate">{call.topic ?? new Date(call.startedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</span>
          <span className="flex shrink-0 gap-2 tabular-nums">
            {call.cost && (
              <span data-testid="card-cost" title={m.cost.title}>
                {formatUsd(call.cost.totalUsd, call.cost.basis === "estimated")}
              </span>
            )}
            {formatDuration(elapsed)}
          </span>
        </div>
      </Link>
    </li>
  );
}
