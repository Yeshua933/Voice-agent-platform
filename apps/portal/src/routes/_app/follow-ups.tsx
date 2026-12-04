import { useQuery, useQueryClient } from "@tanstack/react-query";
import { notFound, Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { canAny } from "../../components/shell/nav";
import { RUBRIC_V1 } from "@vap/scoring";
import { useEffect, useState } from "react";
import { z } from "zod";
import { ScoreBadge } from "../../components/score";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Select } from "../../components/ui/input";
import { useLiveInvalidation } from "../../lib/live";
import { cn } from "../../lib/utils";
import { followUpMessages as m } from "../../messages/follow-ups";
import { getEarlierCalls, getFollowUps, setFollowUp } from "../../server/fns";

/**
 * Follow-up board (Option B): act on calls. The inbox is for understanding a call; this board
 * never shows transcript text and links back to the inbox instead.
 */
export const Route = createFileRoute("/_app/follow-ups")({
  beforeLoad: ({ context }) => {
    if (!context.shell.features.follow_ups || !canAny(context.shell, ["follow_ups:read", "follow_ups:read_assigned"])) throw notFound();
  },
  validateSearch: z.object({ open: z.string().uuid().optional().catch(undefined) }),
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
  const { open } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["follow-ups", shell.active?.tenantId], queryFn: () => getFollowUps() });
  const [dragging, setDragging] = useState<string | null>(null);
  const data = query.data;

  const move = async (callId: string, status: Column | "none") => {
    // Optimistic: move the card now, then confirm with the server.
    queryClient.setQueryData<Data>(["follow-ups", shell.active?.tenantId], (d) =>
      d ? { ...d, cards: status === "none" ? d.cards.filter((c) => c.id !== callId) : d.cards.map((c) => (c.id === callId ? { ...c, status } : c)) } : d,
    );
    await setFollowUp({ data: { callId, status } });
    await queryClient.invalidateQueries({ queryKey: ["follow-ups"] });
    await queryClient.invalidateQueries({ queryKey: ["call", callId] });
  };

  if (!data) return <p className="text-muted-foreground">…</p>;
  const openCard = data.cards.find((c) => c.id === open);

  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">{m.title}</h1>
        <p className="text-sm text-muted-foreground">{data.onlyMine ? m.onlyMine : data.canEdit ? `${m.intro} ${m.dragHint}` : m.readOnly}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {COLUMNS.map((col) => {
          const cards = data.cards.filter((c) => c.status === col);
          return (
            <div
              key={col}
              className={cn("min-h-24 rounded-lg border border-border bg-muted/40 p-2", dragging && data.canEdit && "outline-dashed outline-1 outline-primary")}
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
              <h2 className="mb-2 flex items-center justify-between px-1 text-sm font-medium">
                {m.columns[col]}
                <span className="text-xs text-muted-foreground">{cards.length}</span>
              </h2>
              <ul className="space-y-2">
                {cards.length === 0 && <li className="px-1 text-xs text-muted-foreground">{m.empty}</li>}
                {cards.map((c) => (
                  <li
                    key={c.id}
                    draggable={data.canEdit}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", c.id);
                      setDragging(c.id);
                    }}
                    onDragEnd={() => setDragging(null)}
                    className="rounded-md border border-input bg-surface p-2 shadow-sm placeholder:text-muted-foreground text-sm shadow-sm"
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
                      <div className="mt-1 text-xs">{c.assignedTo ? <Badge>{c.assignedTo}</Badge> : <span className="text-muted-foreground">{m.unassigned}</span>}</div>
                    </button>
                    {data.canEdit && (
                      <div className="mt-2 flex gap-1">
                        {col === "to_call_back" && (
                          <Button size="sm" variant="outline" onClick={() => void move(c.id, "in_progress")}>
                            {m.actions.start}
                          </Button>
                        )}
                        {col !== "done" && (
                          <Button size="sm" variant="outline" onClick={() => void move(c.id, "done")}>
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
      {openCard && (
        <Drawer
          card={openCard}
          canEdit={data.canEdit}
          canAssign={data.canAssign}
          assignees={data.assignees}
          onClose={() => void navigate({ search: {} })}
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
    <div className="fixed inset-0 z-20" role="dialog" aria-modal="true" aria-label={d.title}>
      <button className="absolute inset-0 bg-overlay" aria-label={d.close} onClick={onClose} />
      <aside className="absolute inset-y-0 right-0 w-full max-w-md space-y-4 overflow-y-auto border-l border-border bg-surface p-4 shadow-lg" data-testid="follow-up-drawer">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">
            {d.title}: {card.callerMasked ?? "—"} {card.score !== null && <ScoreBadge score={card.score} />}
          </h2>
          <Button variant="ghost" size="sm" onClick={onClose}>
            {d.close}
          </Button>
        </div>
        <Badge>{m.columns[card.status]}</Badge>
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
          <textarea
            className="w-full rounded-md border border-input bg-surface p-2 shadow-sm placeholder:text-muted-foreground text-sm"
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
                  {new Date(e.startedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                </Link>{" "}
                <span className="text-muted-foreground">{e.topic ?? ""}</span>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
