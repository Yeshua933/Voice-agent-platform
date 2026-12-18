import { useQuery, useQueryClient } from "@tanstack/react-query";
import { notFound, Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { canAny } from "../../components/shell/nav";
import { RUBRIC_V1 } from "@vap/scoring";
import { useEffect, useState } from "react";
import { z } from "zod";
import { ScoreBadge } from "../../components/score";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Select, Textarea } from "../../components/ui/input";
import { DialogTitle, Sheet, SheetContent } from "../../components/ui/dialog";
import { DataList, type ColumnDef } from "../../components/patterns/data-list";
import { Kanban, List } from "lucide-react";
import { useRegisterScreenContext } from "../../lib/assistant-context";
import { useLiveInvalidation } from "../../lib/live";
import { cn } from "../../lib/utils";
import { followUpMessages as m } from "../../messages/follow-ups";
import { getEarlierCalls, getFollowUps, setFollowUp } from "../../server/fns";
import { currentLocale, fmt } from "../../lib/i18n";

/**
 * Follow-up board (Option B): act on calls. The inbox is for understanding a call; this board
 * never shows transcript text and links back to the inbox instead.
 */
export const Route = createFileRoute("/_app/follow-ups")({
  beforeLoad: ({ context }) => {
    if (!context.shell.features.follow_ups || !canAny(context.shell, ["follow_ups:read", "follow_ups:read_assigned"])) throw notFound();
  },
  validateSearch: z.object({
    open: z.string().uuid().optional().catch(undefined),
    layout: z.enum(["board", "list"]).optional().catch(undefined),
    assigned: z.enum(["me", "nobody"]).optional().catch(undefined),
  }),
  component: Board,
});

type Data = Awaited<ReturnType<typeof getFollowUps>>;
type Card = Data["cards"][number];
type Column = Card["status"];
const COLUMNS: Column[] = ["to_call_back", "in_progress", "done"];

function age(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 48 * 60) return `${Math.round(minutes / 60)} h`;
  return `${Math.round(minutes / 1440)} d`;
}

function Board() {
  useLiveInvalidation();
  const { shell } = Route.useRouteContext();
  const search = Route.useSearch();
  const { open } = search;
  const layout = search.layout ?? "board";
  const navigate = useNavigate({ from: Route.fullPath });
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["follow-ups", shell.active?.tenantId], queryFn: () => getFollowUps() });
  const [dragging, setDragging] = useState<string | null>(null);
  const data = query.data;

  useRegisterScreenContext(
    data
      ? {
          layout: layout === "list" ? "sortable-list-view" : "three-column-kanban-board",
          activeFilters: { layout, ...(search.assigned ? { assigned: search.assigned } : {}) },
          selectedEntity: open ? { kind: "call", id: open } : null,
          summary: {
            toCallBack: data.cards.filter((c) => c.status === "to_call_back").length,
            inProgress: data.cards.filter((c) => c.status === "in_progress").length,
            doneRecent: data.cards.filter((c) => c.status === "done").length,
          },
        }
      : null,
    [data, layout, search.assigned, open],
  );

  const move = async (callId: string, status: Column | "none") => {
    // Optimistic: move the card now, then confirm with the server.
    queryClient.setQueryData<Data>(["follow-ups", shell.active?.tenantId], (d) =>
      d ? { ...d, cards: status === "none" ? d.cards.filter((c) => c.id !== callId) : d.cards.map((c) => (c.id === callId ? { ...c, status } : c)) } : d,
    );
    await setFollowUp({ data: { callId, status } });
    await queryClient.invalidateQueries({ queryKey: ["follow-ups"] });
    await queryClient.invalidateQueries({ queryKey: ["call", callId] });
  };

  const lc = m.listColumns;
  const listColumns: ColumnDef<Card>[] = [
    { id: "caller", label: lc.caller, width: "minmax(7rem,1fr)", phone: "title", locked: true, cell: (c) => c.callerMasked ?? "—" },
    { id: "why", label: lc.why, width: "minmax(0,2.5fr)", phone: "sub", cell: (c) => c.topic ?? c.reason ?? "—" },
    { id: "status", label: lc.status, width: "8rem", phone: "end", cell: (c) => <Badge tone={c.status === "done" ? "ok" : c.status === "in_progress" ? "info" : "warn"}>{m.columns[c.status]}</Badge> },
    { id: "score", label: lc.score, width: "4.5rem", cell: (c) => (c.score !== null ? <ScoreBadge score={c.score} /> : "—") },
    { id: "assignee", label: lc.assignee, width: "minmax(0,1.3fr)", cell: (c) => c.assignedTo ?? <span className="text-muted-foreground">{m.unassigned}</span> },
    { id: "age", label: lc.age, width: "5rem", align: "right", cell: (c) => <span className="tabular-nums">{age(c.startedAt)}</span> },
  ];

  if (!data) return <p className="text-muted-foreground">…</p>;
  const openCard = data.cards.find((c) => c.id === open);
  const shown = data.cards.filter((c) => (search.assigned === "me" ? c.assignedTo === shell.email : search.assigned === "nobody" ? !c.assignedTo : true));
  const openCount = data.cards.filter((c) => c.status !== "done").length;
  const setSearch = (patch: Partial<typeof search>) => void navigate({ search: (s) => ({ ...s, ...patch }) });

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-3">
            <h1 className="text-xl font-semibold">{m.title}</h1>
            <span className="text-sm text-muted-foreground">{m.count(openCount)}</span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{data.onlyMine ? m.onlyMine : data.canEdit ? `${m.intro} ${m.dragHint}` : m.readOnly}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!data.onlyMine && (
            <Select value={search.assigned ?? ""} onChange={(e) => setSearch({ assigned: (e.target.value || undefined) as typeof search.assigned })} aria-label={m.assigned.label} className="h-8" data-testid="filter-assigned">
              <option value="">{`${m.assigned.label}: ${m.assigned.anyone}`}</option>
              <option value="me">{m.assigned.me}</option>
              <option value="nobody">{m.assigned.nobody}</option>
            </Select>
          )}
          <div className="flex rounded-md border border-input bg-muted p-0.5" role="group" aria-label={m.layout.label}>
            {(["board", "list"] as const).map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={layout === l}
                onClick={() => setSearch({ layout: l === "board" ? undefined : l })}
                className={cn("flex items-center gap-1.5 rounded px-2.5 py-1 text-sm", layout === l ? "bg-surface font-medium shadow-sm" : "text-muted-foreground hover:text-foreground")}
              >
                {l === "board" ? <Kanban className="size-4" aria-hidden /> : <List className="size-4" aria-hidden />}
                {m.layout[l]}
              </button>
            ))}
          </div>
        </div>
      </div>
      {layout === "list" ? (
        <DataList
          columns={listColumns}
          rows={shown}
          rowKey={(c) => c.id}
          rowLink={(c) => ({ to: "/follow-ups", search: { ...search, open: c.id } })}
          empty={m.emptyFiltered}
          loading="…"
          rowTestId="follow-up-row"
          label={m.title}
        />
      ) : (
      <div className="grid gap-4 md:grid-cols-3">
        {COLUMNS.map((col) => {
          const cards = shown.filter((c) => c.status === col);
          return (
            <div
              key={col}
              className={cn("min-h-32 rounded-lg border border-border bg-canvas p-2", dragging && data.canEdit && "outline-dashed outline-2 outline-primary/50")}
              onDragOver={(e) => data.canEdit && e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData("text/plain");
                setDragging(null);
                if (id && data.cards.find((c) => c.id === id)?.status !== col) void move(id, col);
              }}
              data-testid={`column-${col}`}
              aria-label={m.columns[col]}
            >
              <h2 className="mb-2 flex items-center gap-2 px-1 pt-1 text-sm font-semibold">
                <span className={cn("size-2 rounded-full", col === "to_call_back" ? "bg-warn" : col === "in_progress" ? "bg-primary" : "bg-ok")} aria-hidden />
                {m.columns[col]}
                <span className="ml-auto rounded bg-muted px-1.5 text-xs font-medium tabular-nums text-muted-foreground">{cards.length}</span>
              </h2>
              <ul className="space-y-2">
                {cards.length === 0 && <li className="rounded-md border border-dashed border-border px-2 py-6 text-center text-xs text-muted-foreground">{m.empty}</li>}
                {cards.map((c) => (
                  <li
                    key={c.id}
                    draggable={data.canEdit}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", c.id);
                      setDragging(c.id);
                    }}
                    onDragEnd={() => setDragging(null)}
                    className={cn("rounded-md border border-border bg-surface p-3 text-sm shadow-sm transition-shadow hover:shadow-md", data.canEdit && "cursor-grab active:cursor-grabbing", c.id === open && "ring-2 ring-primary/40")}
                    data-testid="follow-up-card"
                    data-call-id={c.id}
                  >
                    <button className="block w-full text-left" onClick={() => void navigate({ search: { open: c.id } })}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">{c.callerMasked ?? "—"}</span>
                        <span className="flex items-center gap-1">
                          {c.score !== null && <ScoreBadge score={c.score} />}
                          <span className="text-xs text-muted-foreground">{age(c.startedAt)}</span>
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-xs text-muted-foreground">{c.topic ?? c.reason ?? "—"}</div>
                      <div className="mt-2 text-xs">{c.assignedTo ? <Badge tone="neutral">{c.assignedTo}</Badge> : <span className="text-muted-foreground">{m.unassigned}</span>}</div>
                    </button>
                    {data.canEdit && (
                      <div className="mt-3 flex gap-1.5">
                        {col === "to_call_back" && (
                          <Button size="sm" variant="secondary" onClick={() => void move(c.id, "in_progress")}>
                            {m.actions.start}
                          </Button>
                        )}
                        {col !== "done" && (
                          <Button size="sm" variant="secondary" onClick={() => void move(c.id, "done")}>
                            {m.actions.done}
                          </Button>
                        )}
                        {col === "done" && (
                          <Button size="sm" variant="ghost" onClick={() => void move(c.id, "to_call_back")}>
                            {m.actions.reopen}
                          </Button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      )}
      {openCard && (
        <Drawer
          card={openCard}
          canEdit={data.canEdit}
          canAssign={data.canAssign}
          assignees={data.assignees}
          onClose={() => setSearch({ open: undefined })}
          onChanged={() => queryClient.invalidateQueries({ queryKey: ["follow-ups"] })}
          onMove={move}
        />
      )}
    </section>
  );
}

function Drawer({
  card,
  canEdit,
  canAssign,
  assignees,
  onClose,
  onChanged,
  onMove,
}: {
  card: Card;
  canEdit: boolean;
  canAssign: boolean;
  assignees: Data["assignees"];
  onClose: () => void;
  onChanged: () => Promise<void>;
  onMove: (id: string, status: Column | "none") => Promise<void>;
}) {
  const d = m.drawer;
  const [note, setNote] = useState(card.note ?? "");
  const [saved, setSaved] = useState(false);
  useEffect(() => setNote(card.note ?? ""), [card.id, card.note]);
  const earlier = useQuery({ queryKey: ["earlier", card.id], queryFn: () => getEarlierCalls({ data: { callId: card.id } }) });
  const save = async (change: { note?: string | null; assignedTo?: string | null }) => {
    await setFollowUp({ data: { callId: card.id, ...change } });
    await onChanged();
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };
  const weakest = RUBRIC_V1.find((r) => r.key === card.weakest)?.label;
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="gap-5" data-testid="follow-up-drawer" aria-describedby={undefined} closeLabel={d.close}>
        <DialogTitle className="flex items-center gap-2 pr-8">
          {d.title}: {card.callerMasked ?? "—"} {card.score !== null && <ScoreBadge score={card.score} />}
        </DialogTitle>
        <Badge tone={card.status === "done" ? "ok" : card.status === "in_progress" ? "info" : "warn"} className="self-start">{m.columns[card.status]}</Badge>
        <div>
          <h3 className="text-xs font-medium text-muted-foreground">{d.reason}</h3>
          <p className="text-sm">{card.reason ?? d.noReason}</p>
        </div>
        {card.summary && (
          <div>
            <h3 className="text-xs font-medium text-muted-foreground">{d.summary}</h3>
            <p className="text-sm">{card.summary}</p>
          </div>
        )}
        {weakest && (
          <div>
            <h3 className="text-xs font-medium text-muted-foreground">{d.weakest}</h3>
            <p className="text-sm">{weakest}</p>
          </div>
        )}
        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted-foreground">{d.assignee}</span>
          <Select
            className="w-full"
            disabled={!canAssign}
            value={card.assignedTo ?? ""}
            onChange={(e) => void save({ assignedTo: e.target.value || null })}
            data-testid="assignee"
          >
            <option value="">{m.unassigned}</option>
            {assignees.map((a) => (
              <option key={a.email} value={a.email}>
                {a.email}
              </option>
            ))}
          </Select>
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted-foreground">{d.note}</span>
          <Textarea
            className="w-full"
            rows={3}
            disabled={!canEdit}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            data-testid="follow-up-note"
          />
        </label>
        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => void save({ note: note || null })}>
              {d.saveNote}
            </Button>
            {card.status === "to_call_back" && (
              <Button size="sm" variant="outline" onClick={() => void onMove(card.id, "in_progress")}>
                {m.actions.start}
              </Button>
            )}
            {card.status !== "done" && (
              <Button size="sm" variant="outline" onClick={() => void onMove(card.id, "done")}>
                {m.actions.done}
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => void onMove(card.id, "none").then(onClose)}>
              {m.actions.remove}
            </Button>
            {saved && <span className="text-xs text-ok">{d.saved}</span>}
          </div>
        )}
        <Link to="/calls/$callId" params={{ callId: card.id }} className="inline-block text-sm font-medium text-primary hover:underline" data-testid="open-call">
          {m.actions.open}
        </Link>
        <div>
          <h3 className="text-xs font-medium text-muted-foreground">{d.earlier}</h3>
          {earlier.data?.length === 0 && <p className="text-sm text-muted-foreground">{d.noEarlier}</p>}
          <ul className="space-y-1 text-sm">
            {earlier.data?.map((e) => (
              <li key={e.id}>
                <Link to="/calls/$callId" params={{ callId: e.id }} className="text-primary hover:underline">
                  {fmt.dateTime(e.startedAt)}
                </Link>{" "}
                <span className="text-muted-foreground">{e.topic ?? ""}</span>
              </li>
            ))}
          </ul>
        </div>
      </SheetContent>
    </Sheet>
  );
}
