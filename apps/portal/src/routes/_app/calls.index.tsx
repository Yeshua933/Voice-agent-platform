import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { createColumnHelper, flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { useEffect, useState } from "react";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Input, Select } from "../../components/ui/input";
import { TBody, THead, Table, Td, Th, Tr } from "../../components/ui/table";
import { cn } from "../../lib/utils";
import { callsMessages as m } from "../../messages/calls";
import { callFiltersSchema, getCalls, type CallFiltersInput } from "../../server/fns";

/** Call history for the active business. Filters live in the URL, so a reload or a shared link keeps them. */
export const Route = createFileRoute("/_app/calls/")({
  validateSearch: callFiltersSchema,
  component: CallsPage,
});

type CallRow = Awaited<ReturnType<typeof getCalls>>[number];
const col = createColumnHelper<CallRow>();

const statusClass: Record<string, string> = {
  live: "border-live text-live",
  ringing: "border-warn text-warn",
  ended: "text-muted-foreground",
  failed: "border-live text-live",
  abandoned: "text-warn",
};

function formatDuration(seconds: number | null) {
  if (seconds === null) return "—";
  const min = Math.floor(seconds / 60);
  return `${min}:${String(seconds % 60).padStart(2, "0")}`;
}

const columns = [
  col.accessor("startedAt", {
    header: m.columns.started,
    cell: (c) => (
      <Link to="/calls/$callId" params={{ callId: c.row.original.id }} className="font-medium text-primary hover:underline">
        {new Date(c.getValue()).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
      </Link>
    ),
  }),
  col.accessor("callerMasked", { header: m.columns.caller, cell: (c) => c.getValue() ?? m.unknownCaller }),
  col.accessor("status", {
    header: m.columns.status,
    cell: (c) => (
      <Badge className={statusClass[c.getValue()]}>
        {c.getValue() === "live" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-live" aria-hidden />}
        {m.status[c.getValue()] ?? c.getValue()}
      </Badge>
    ),
  }),
  col.accessor("durationSeconds", { header: m.columns.duration, cell: (c) => formatDuration(c.getValue()), meta: { hideOnPhone: true } }),
  col.accessor("topic", { header: m.columns.topic, cell: (c) => c.getValue() ?? m.noTopic, meta: { hideOnPhone: true } }),
];

function CallsPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { shell } = Route.useRouteContext();
  const [q, setQ] = useState(search.q ?? "");

  // Search box writes to the URL after a short pause.
  useEffect(() => {
    const t = setTimeout(() => {
      if ((search.q ?? "") !== q) void navigate({ search: (s) => ({ ...s, q: q || undefined }), replace: true });
    }, 300);
    return () => clearTimeout(t);
  }, [q, search.q, navigate]);

  const setFilter = (patch: Partial<CallFiltersInput>) => void navigate({ search: (s) => ({ ...s, ...patch }) });

  const calls = useQuery({
    queryKey: ["calls", shell.active?.tenantId, search],
    queryFn: () => getCalls({ data: search }),
    placeholderData: keepPreviousData,
  });

  const table = useReactTable({ data: calls.data ?? [], columns, getCoreRowModel: getCoreRowModel() });
  const hasFilters = Boolean(search.status || search.from || search.to || search.q);

  return (
    <section className="space-y-4">
      <div className="flex items-baseline justify-between">
        <h1 className="text-xl font-semibold">{m.title}</h1>
        {calls.data && <span className="text-sm text-muted-foreground">{m.count(calls.data.length)}</span>}
      </div>

      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => e.preventDefault()} aria-label="Filters">
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {m.filters.status}
          <Select
            value={search.status ?? ""}
            onChange={(e) => setFilter({ status: (e.target.value || undefined) as CallFiltersInput["status"] })}
            data-testid="filter-status"
          >
            <option value="">{m.status.all}</option>
            {["live", "ended", "ringing", "failed", "abandoned"].map((s) => (
              <option key={s} value={s}>
                {m.status[s]}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {m.filters.from}
          <Input type="date" value={search.from ?? ""} onChange={(e) => setFilter({ from: e.target.value || undefined })} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {m.filters.to}
          <Input type="date" value={search.to ?? ""} onChange={(e) => setFilter({ to: e.target.value || undefined })} />
        </label>
        <label className="flex min-w-40 flex-1 flex-col gap-1 text-xs text-muted-foreground">
          {m.filters.search}
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={m.filters.searchPlaceholder} data-testid="filter-search" />
        </label>
        {hasFilters && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setQ("");
              void navigate({ search: {} });
            }}
          >
            {m.filters.clear}
          </Button>
        )}
      </form>

      {calls.isLoading ? (
        <p className="text-muted-foreground">{m.loading}</p>
      ) : calls.data?.length === 0 ? (
        <p className="text-muted-foreground">{m.empty}</p>
      ) : (
        <Table data-testid="calls-table">
          <THead>
            {table.getHeaderGroups().map((hg) => (
              <Tr key={hg.id}>
                {hg.headers.map((h) => (
                  <Th key={h.id} className={cn((h.column.columnDef.meta as { hideOnPhone?: boolean })?.hideOnPhone && "hidden sm:table-cell")}>
                    {flexRender(h.column.columnDef.header, h.getContext())}
                  </Th>
                ))}
              </Tr>
            ))}
          </THead>
          <TBody>
            {table.getRowModel().rows.map((row) => (
              <Tr key={row.id}>
                {row.getVisibleCells().map((cell) => (
                  <Td key={cell.id} className={cn((cell.column.columnDef.meta as { hideOnPhone?: boolean })?.hideOnPhone && "hidden sm:table-cell")}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </Td>
                ))}
              </Tr>
            ))}
          </TBody>
        </Table>
      )}
    </section>
  );
}
