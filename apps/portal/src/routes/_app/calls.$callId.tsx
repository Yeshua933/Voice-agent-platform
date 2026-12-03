import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { StatusBadge } from "../../components/status-badge";
import { Button } from "../../components/ui/button";
import { formatUsd } from "../../lib/money";
import { formatDuration, useElapsed } from "../../lib/time";
import { cn } from "../../lib/utils";
import { inboxMessages as m } from "../../messages/inbox";
import { getCallDetails } from "../../server/fns";

interface Line {
  seq: number;
  speaker: "caller" | "agent";
  source: string;
  text: string;
  at: string;
}

export const Route = createFileRoute("/_app/calls/$callId")({
  component: CallView,
});

/** Live transcript over Server-Sent Events; resumes after the last line it has (Last-Event-ID). */
function useTranscript(callId: string, onStatus: () => void) {
  const [lines, setLines] = useState<Line[]>([]);
  const [connection, setConnection] = useState("connecting");
  const seen = useRef(new Set<number>());
  useEffect(() => {
    setLines([]);
    seen.current = new Set();
    const source = new EventSource(`/api/calls/${callId}/stream`);
    source.onopen = () => setConnection("live");
    source.onerror = () => setConnection("reconnecting");
    source.addEventListener("line", (e) => {
      const line = JSON.parse((e as MessageEvent).data) as Line;
      if (seen.current.has(line.seq)) return; // never show a line twice
      seen.current.add(line.seq);
      setLines((prev) => [...prev, line].sort((a, b) => a.seq - b.seq));
    });
    source.addEventListener("status", onStatus);
    source.addEventListener("cost", onStatus);
    return () => source.close();
  }, [callId, onStatus]);
  return { lines, connection };
}

function CallView() {
  const { callId } = Route.useParams();
  const search = Route.useSearch();
  const details = useQuery({ queryKey: ["call", callId], queryFn: () => getCallDetails({ data: { callId } }) });
  const refetch = details.refetch;
  const onStatus = useCallback(() => void refetch(), [refetch]);
  const { lines, connection } = useTranscript(callId, onStatus);
  const [sheetOpen, setSheetOpen] = useState(false);
  const call = details.data;

  if (details.isSuccess && !call) return <p className="text-muted-foreground">Not found.</p>;

  return (
    <div className="lg:grid lg:h-full lg:grid-cols-[1fr_280px] lg:gap-4">
      <section className="flex h-[calc(100dvh-7.5rem)] min-h-0 flex-col md:h-full" aria-label="Transcript">
        <header className="flex items-center gap-2 border-b border-border pb-2">
          <Link to="/calls" search={search} className="text-sm text-primary hover:underline md:hidden">
            ← {m.back}
          </Link>
          <span className="font-medium">{call?.callerMasked ?? "…"}</span>
          {call && <StatusBadge status={call.status} />}
          {call && <LiveDuration call={call} />}
          {call?.cost && (
            <span className="text-sm font-medium tabular-nums" title={m.cost.title} data-testid="cost-total">
              {formatUsd(call.cost.totalUsd, call.cost.basis === "estimated")}
            </span>
          )}
          <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground" data-testid="connection" title={m.connection[connection]}>
            <span
              className={cn("h-2 w-2 rounded-full", connection === "live" ? "bg-ok" : "animate-pulse bg-warn")}
              aria-hidden
            />
            {/* Text label from sm up; on a phone the dot carries it (and the title / screen-reader text). */}
            <span className="sr-only sm:not-sr-only">{m.connection[connection] ?? connection}</span>
          </span>
          <Button variant="outline" size="sm" className="lg:hidden" onClick={() => setSheetOpen(true)}>
            {m.details.open}
          </Button>
        </header>
        <Transcript lines={lines} costBySeq={call?.cost?.bySeq} />
      </section>

      <aside className="hidden min-h-0 overflow-y-auto border-l border-border pl-4 lg:block" aria-label={m.details.title}>
        {call && <Details call={call} />}
      </aside>

      {sheetOpen && call && (
        <div className="fixed inset-0 z-20 lg:hidden" role="dialog" aria-modal="true" aria-label={m.details.title}>
          <button className="absolute inset-0 bg-black/40" aria-label={m.details.close} onClick={() => setSheetOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[80dvh] overflow-y-auto rounded-t-xl border-t border-border bg-background p-4 shadow-xl">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-semibold">{m.details.title}</h2>
              <Button variant="ghost" size="sm" onClick={() => setSheetOpen(false)}>
                {m.details.close}
              </Button>
            </div>
            <Details call={call} />
          </div>
        </div>
      )}
    </div>
  );
}

type CallData = NonNullable<Awaited<ReturnType<typeof getCallDetails>>>;

function LiveDuration({ call }: { call: CallData }) {
  const live = call.status === "live" || call.status === "ringing";
  const elapsed = useElapsed(call.startedAt, call.endedAt, live);
  return <span className="text-sm tabular-nums text-muted-foreground">{formatDuration(elapsed)}</span>;
}

/** Stays pinned to the newest line while you are at the bottom; otherwise offers "Jump to latest". */
function Transcript({ lines, costBySeq }: { lines: Line[]; costBySeq?: Record<number, string> }) {
  const box = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const [unseen, setUnseen] = useState(0);
  const lastCount = useRef(0);

  const scrollToEnd = () => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
    setUnseen(0);
  };

  useLayoutEffect(() => {
    const added = lines.length - lastCount.current;
    lastCount.current = lines.length;
    if (added <= 0) return;
    if (atBottom.current) scrollToEnd();
    else setUnseen((n) => n + added);
  }, [lines.length]);

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={box}
        className="h-full overflow-y-auto py-3"
        onScroll={(e) => {
          const el = e.currentTarget;
          atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
          if (atBottom.current) setUnseen(0);
        }}
        data-testid="transcript-scroll"
      >
        {lines.length === 0 && <p className="text-sm text-muted-foreground">{m.noLines}</p>}
        <ol className="space-y-2" data-testid="transcript">
          {lines.map((l) => (
            <li key={l.seq} value={l.seq} className={cn("max-w-[85%] rounded-lg p-2", l.speaker === "agent" ? "bg-muted" : "ml-auto border border-border")}>
              <div className="text-xs text-muted-foreground">
                {l.speaker === "agent" ? m.agent : m.caller}
                {l.source === "transcription" && <span data-testid="transcribed"> · {m.transcribed}</span>}
                {" · "}
                {new Date(l.at).toLocaleTimeString(undefined, { timeStyle: "medium" })}
                {costBySeq?.[l.seq] && (
                  <span className="float-right tabular-nums" title={m.cost.lineTitle} data-testid="line-cost">
                    {formatUsd(costBySeq[l.seq])}
                  </span>
                )}
              </div>
              {l.text}
            </li>
          ))}
        </ol>
      </div>
      {unseen > 0 && (
        <Button size="sm" className="absolute bottom-2 left-1/2 -translate-x-1/2 shadow" onClick={scrollToEnd} data-testid="jump-latest">
          {m.jumpToLatest(unseen)}
        </Button>
      )}
    </div>
  );
}

function Details({ call }: { call: CallData }) {
  const d = m.details;
  const live = call.status === "live" || call.status === "ringing";
  const elapsed = useElapsed(call.startedAt, call.endedAt, live);
  const rows: Array<[string, React.ReactNode]> = [
    [d.status, <StatusBadge key="s" status={call.status} />],
    [d.caller, call.callerMasked ?? d.none],
    [d.called, call.calledNumber],
    [d.started, new Date(call.startedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" })],
    [d.duration, formatDuration(elapsed)],
    [d.context, call.contextVersion ? `v${call.contextVersion}` : d.none],
    [d.topic, call.topic ?? d.none],
    [d.summary, call.summary ?? d.none],
    [d.outcome, call.outcome ?? d.none],
    [d.followUp, m.followUp[call.followUp] ?? call.followUp],
  ];
  return (
    <div className="space-y-4 text-sm" data-testid="details">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {call.cost && <CostBreakdown cost={call.cost} />}
      <div>
        <h3 className="mb-1 font-medium">{d.events}</h3>
        <ol className="space-y-0.5 text-xs text-muted-foreground">
          {call.events.length === 0 && <li>{d.none}</li>}
          {call.events.map((e, i) => (
            <li key={i}>
              {new Date(e.at).toLocaleTimeString(undefined, { timeStyle: "medium" })} · {m.events[e.type] ?? e.type}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** Platform admin only (gate D3): what the call has cost, by part. Refreshes live with each new cost. */
function CostBreakdown({ cost }: { cost: NonNullable<CallData["cost"]> }) {
  const c = m.cost;
  return (
    <div data-testid="cost-breakdown">
      <h3 className="mb-1 font-medium">{c.title}</h3>
      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 tabular-nums">
        {cost.byPart.map((p) => (
          <div key={`${p.part}-${p.basis}`} className="contents">
            <dt className="text-muted-foreground">
              {c.parts[p.part] ?? p.part}
              {p.basis === "estimated" && <span className="text-xs"> ({c.estimated})</span>}
            </dt>
            <dd className="text-right">{formatUsd(p.usd, p.basis === "estimated")}</dd>
          </div>
        ))}
        <dt className="border-t border-border pt-1 font-medium">{c.total}</dt>
        <dd className="border-t border-border pt-1 text-right font-medium">{formatUsd(cost.totalUsd, cost.basis === "estimated")}</dd>
      </dl>
      {cost.basis === "estimated" && <p className="mt-1 text-xs text-muted-foreground">{c.estimatedNote}</p>}
    </div>
  );
}
