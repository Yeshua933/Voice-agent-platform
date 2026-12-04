import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { AsideSection, RecordHeader, RecordLayout, type RecordTab } from "../../components/patterns/record-page";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { RatingBars, ScoreBadge, Sparkline, scoreClass } from "../../components/score";
import { StatusBadge } from "../../components/status-badge";
import { Button } from "../../components/ui/button";
import { formatUsd } from "../../lib/money";
import { formatDuration, useElapsed } from "../../lib/time";
import { cn } from "../../lib/utils";
import { inboxMessages as m } from "../../messages/inbox";
import { RUBRIC_V1 } from "@vap/scoring";
import { getCallDetails, rateCall, setFollowUp } from "../../server/fns";
import { followUpMessages as fm } from "../../messages/follow-ups";
import { currentLocale } from "../../lib/i18n";

interface ToolLine {
  id: string;
  seq: number;
  name: string;
  arguments: Record<string, unknown>;
  status: "running" | "ok" | "error";
  durationMs: number | null;
  resultSummary: string | null;
}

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
  const [tools, setTools] = useState<ToolLine[]>([]);
  const [connection, setConnection] = useState("connecting");
  const seen = useRef(new Set<number>());
  useEffect(() => {
    setLines([]);
    setTools([]);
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
    source.addEventListener("tools", (e) => setTools(JSON.parse((e as MessageEvent).data) as ToolLine[]));
    source.addEventListener("score", onStatus);
    source.addEventListener("follow_up", onStatus);
    return () => source.close();
  }, [callId, onStatus]);
  return { lines, tools, connection };
}

function CallView() {
  const { callId } = Route.useParams();
  const search = Route.useSearch();
  const details = useQuery({ queryKey: ["call", callId], queryFn: () => getCallDetails({ data: { callId } }) });
  const refetch = details.refetch;
  const onStatus = useCallback(() => void refetch(), [refetch]);
  const { lines, tools, connection } = useTranscript(callId, onStatus);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [tab, setTab] = useState("transcript");
  const [highlight, setHighlight] = useState<{ seq: number; at: number } | null>(null);
  const call = details.data;
  // Evidence link: close the phone sheet, open the transcript, then scroll to and highlight the line.
  const showLine = useCallback((seq: number) => {
    setSheetOpen(false);
    setTab("transcript");
    setHighlight({ seq, at: Date.now() });
  }, []);
  const agentSeqs = lines.filter((l) => l.speaker === "agent").map((l) => l.seq);

  if (details.isSuccess && !call) return <p className="text-muted-foreground">Not found.</p>;

  const t = m.recordTabs;
  const tabs: RecordTab[] = [
    { value: "transcript", label: t.transcript },
    ...(call?.scoringOn ? [{ value: "score", label: t.score }] : []),
    ...(tools.length > 0 ? [{ value: "tools", label: t.tools, count: tools.length }] : []),
    ...(call?.cost ? [{ value: "cost", label: t.cost }] : []),
    { value: "activity", label: t.activity },
  ];
  const current = tabs.some((x) => x.value === tab) ? tab : "transcript";

  const header = (
    <RecordHeader
      back={
        <Button variant="ghost" size="icon-sm" asChild>
          <Link to="/calls" search={search} aria-label={m.back}>
            <ArrowLeft />
          </Link>
        </Button>
      }
      title={call?.callerMasked ?? "…"}
      facts={
        call && (
          <>
            <StatusBadge status={call.status} />
            <LiveDuration call={call} />
            {call.score && call.scoringOn && <ScoreBadge score={call.score.overall} />}
            {call.cost && (
              <span className="font-medium tabular-nums text-foreground" title={m.cost.title} data-testid="cost-total">
                {formatUsd(call.cost.totalUsd, call.cost.basis === "estimated")}
              </span>
            )}
          </>
        )
      }
      status={
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground" data-testid="connection" title={m.connection[connection]}>
          <span className={cn("size-2 rounded-full", connection === "live" ? "bg-ok" : "animate-pulse bg-warn")} aria-hidden />
          {/* Text label from sm up; on a phone the dot carries it (and the title / screen-reader text). */}
          <span className="sr-only sm:not-sr-only">{m.connection[connection] ?? connection}</span>
        </span>
      }
      actions={call && <FollowUpControl call={call} />}
    />
  );

  return (
    <RecordLayout
      header={header}
      tabs={tabs}
      tab={current}
      onTabChange={setTab}
      aside={call ? <Aside call={call} onShowScore={() => (setSheetOpen(false), setTab("score"))} /> : null}
      asideTitle={m.details.title}
      detailsOpen={sheetOpen}
      onDetailsOpenChange={setSheetOpen}
      detailsButton={m.details.open}
      closeLabel={m.details.close}
    >
      {current === "transcript" && <Transcript lines={lines} tools={tools} costBySeq={call?.cost?.bySeq} highlight={highlight} />}
      {current === "score" && call && (
        <div className="h-full overflow-y-auto py-4">
          <ScoreDetail call={call} onShowLine={showLine} />
        </div>
      )}
      {current === "tools" && (
        <ol className="h-full space-y-2 overflow-y-auto py-4" data-testid="tools-tab">
          {tools.map((tool) => (
            <ToolItem key={tool.id} tool={tool} />
          ))}
        </ol>
      )}
      {current === "cost" && call?.cost && (
        <div className="h-full max-w-md overflow-y-auto py-4 text-sm">
          <CostBreakdown cost={call.cost} agentSeqs={agentSeqs} />
        </div>
      )}
      {current === "activity" && call && (
        <ol className="h-full space-y-1 overflow-y-auto py-4 text-sm" data-testid="activity">
          {call.events.length === 0 && <li className="text-muted-foreground">{m.details.none}</li>}
          {call.events.map((e, i) => (
            <li key={i} className="flex gap-3">
              <span className="w-24 shrink-0 tabular-nums text-muted-foreground">{new Date(e.at).toLocaleTimeString(currentLocale(), { timeStyle: "medium" })}</span>
              {m.events[e.type] ?? e.type}
            </li>
          ))}
        </ol>
      )}
    </RecordLayout>
  );
}

type CallData = NonNullable<Awaited<ReturnType<typeof getCallDetails>>>;

function LiveDuration({ call }: { call: CallData }) {
  const live = call.status === "live" || call.status === "ringing";
  const elapsed = useElapsed(call.startedAt, call.endedAt, live);
  return <span className="text-sm tabular-nums text-muted-foreground">{formatDuration(elapsed)}</span>;
}

/** Stays pinned to the newest line while you are at the bottom; otherwise offers "Jump to latest". */
function Transcript({
  lines,
  tools,
  costBySeq,
  highlight,
}: {
  lines: Line[];
  tools: ToolLine[];
  costBySeq?: Record<number, string>;
  highlight: { seq: number; at: number } | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState<number | null>(null);
  useEffect(() => {
    if (!highlight) return;
    const el = box.current?.querySelector(`[data-seq="${highlight.seq}"]`);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    setLit(highlight.seq);
    const t = setTimeout(() => setLit(null), 2500);
    return () => clearTimeout(t);
  }, [highlight]);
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
            <li
              key={l.seq}
              value={l.seq}
              data-seq={l.seq}
              data-highlighted={lit === l.seq ? "true" : undefined}
              className={cn(
                "max-w-[85%] rounded-lg p-2 transition-shadow",
                l.speaker === "agent" ? "bg-muted" : "ml-auto border border-border",
                lit === l.seq && "ring-2 ring-primary",
              )}
            >
              <span className="mr-1 text-xs text-muted-foreground tabular-nums">{l.seq}.</span>
              <div className="text-xs text-muted-foreground">
                {l.speaker === "agent" ? m.agent : m.caller}
                {l.source === "transcription" && <span data-testid="transcribed"> · {m.transcribed}</span>}
                {" · "}
                {new Date(l.at).toLocaleTimeString(currentLocale(), { timeStyle: "medium" })}
                {costBySeq?.[l.seq] && (
                  <span className="float-right tabular-nums" title={m.cost.lineTitle} data-testid="line-cost">
                    {formatUsd(costBySeq[l.seq])}
                  </span>
                )}
              </div>
              {l.text}
            </li>
          )).flatMap((li, i) => [li, ...tools.filter((t) => t.seq === lines[i]!.seq).map((t) => <ToolItem key={t.id} tool={t} />)])}
          {tools.filter((t) => !lines.some((l) => l.seq === t.seq)).map((t) => (
            <ToolItem key={t.id} tool={t} />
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

/** Side panel: the call's facts, then its score summary and the rating form. */
function Aside({ call, onShowScore }: { call: CallData; onShowScore: () => void }) {
  const d = m.details;
  const live = call.status === "live" || call.status === "ringing";
  const elapsed = useElapsed(call.startedAt, call.endedAt, live);
  const rows: Array<[string, React.ReactNode]> = [
    [d.status, <StatusBadge key="s" status={call.status} />],
    [d.caller, call.callerMasked ?? d.none],
    [d.called, call.calledNumber],
    [d.started, new Date(call.startedAt).toLocaleString(currentLocale(), { dateStyle: "medium", timeStyle: "medium" })],
    [d.duration, formatDuration(elapsed)],
    [d.context, call.contextVersion ? `v${call.contextVersion}` : d.none],
    [d.topic, call.topic ?? d.none],
    [d.summary, call.summary ?? d.none],
    [d.outcome, call.outcome ?? d.none],
    [d.followUp, m.followUp[call.followUp] ?? call.followUp],
  ];
  return (
    <div className="text-sm" data-testid="details">
      <AsideSection title={m.aside.details}>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="min-w-0 break-words">{v}</dd>
            </div>
          ))}
        </dl>
      </AsideSection>
      {call.scoringOn && (
        <AsideSection title={m.aside.score}>
          <ScoreSummary call={call} onShowScore={onShowScore} />
        </AsideSection>
      )}
    </div>
  );
}

/** Platform admin only (gate D3): what the call has cost, by part. Refreshes live with each new cost. */
function CostBreakdown({ cost, agentSeqs }: { cost: NonNullable<CallData["cost"]>; agentSeqs: number[] }) {
  const c = m.cost;
  const perTurn = agentSeqs.map((seq) => Number(cost.bySeq[seq] ?? 0)).filter((v) => v > 0);
  return (
    <div data-testid="cost-breakdown">
      <h2 className="mb-2 font-medium">{c.title}</h2>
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
      {perTurn.length > 1 && (
        <div className="mt-2 flex items-end gap-2 text-xs text-muted-foreground">
          <Sparkline values={perTurn} label={m.sparkline} />
          <span>{m.sparkline}</span>
        </div>
      )}
    </div>
  );
}

function EvidenceLinks({ lines, onShowLine }: { lines: number[]; onShowLine: (seq: number) => void }) {
  if (lines.length === 0) return null;
  return (
    <span className="ml-1 inline-flex flex-wrap gap-1">
      {lines.map((seq) => (
        <button
          key={seq}
          type="button"
          className="rounded border border-border px-1 text-xs text-primary hover:bg-muted"
          onClick={() => onShowLine(seq)}
          aria-label={m.score.showLine(seq)}
          data-testid="evidence-link"
        >
          {m.score.evidence} {seq}
        </button>
      ))}
    </span>
  );
}

/** Side panel: the overall score (or "not scored yet"), flag count and the rating form. */
function ScoreSummary({ call, onShowScore }: { call: CallData; onShowScore: () => void }) {
  const sc = m.score;
  const score = call.score;
  if (!score) {
    return call.status === "live" || call.status === "ringing" ? <p className="text-xs text-muted-foreground">—</p> : <p className="text-xs text-muted-foreground">{sc.pending}</p>;
  }
  return (
    <div className="space-y-3" data-testid="score-panel">
      <div className="flex items-baseline gap-2">
        <span className={cn("rounded-md border px-2 text-2xl font-semibold tabular-nums", scoreClass(score.overall))} data-testid="score-overall">
          {score.overall}
        </span>
        <span className="text-xs text-muted-foreground">{sc.outOf}</span>
        <Button variant="link" size="sm" className="ml-auto" onClick={onShowScore}>
          {m.recordTabs.score} →
        </Button>
      </div>
      {score.flags.length > 0 && (
        <p className={cn("text-xs font-medium", score.flags.some((f) => f.hardFail) ? "text-live" : "text-warn")}>⚑ {score.flags.map((f) => sc.flagLabels[f.code] ?? f.code).join(", ")}</p>
      )}
      <RatingForm call={call} />
    </div>
  );
}

/** Score tab: hard-fail flags and each criterion with its reason and evidence links. */
function ScoreDetail({ call, onShowLine }: { call: CallData; onShowLine: (seq: number) => void }) {
  const sc = m.score;
  const score = call.score;
  if (!score) return <p className="text-sm text-muted-foreground">{sc.pending}</p>;
  const order = RUBRIC_V1.map((d) => d.key as string);
  const criteria = Object.entries(score.criteria).sort(([a], [b]) => order.indexOf(a) - order.indexOf(b));
  return (
    <div className="max-w-2xl space-y-4" data-testid="score-detail">
      <div className="flex items-baseline gap-2">
        <span className={cn("rounded-md border px-2 text-3xl font-semibold tabular-nums", scoreClass(score.overall))}>{score.overall}</span>
        <span className="text-sm text-muted-foreground">{sc.outOf}</span>
      </div>
      {score.flags.length > 0 && (
        <ul className="space-y-1" aria-label={sc.flags}>
          {score.flags.map((f, i) => (
            <li key={i} className={cn("rounded-md border p-2 text-sm", f.hardFail ? "border-live/30 bg-live/10 text-live" : "border-warn/30 bg-warn/10 text-warn")} data-testid="score-flag">
              <span className="font-semibold">⚑ {sc.flagLabels[f.code] ?? f.code}</span> — {f.message}
              <EvidenceLinks lines={f.lines} onShowLine={onShowLine} />
            </li>
          ))}
        </ul>
      )}
      <ul className="divide-y divide-border rounded-lg border border-border bg-surface" aria-label={sc.criteria}>
        {criteria.map(([key, c]) => (
          <li key={key} className="space-y-1 p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">{RUBRIC_V1.find((d) => d.key === key)?.label ?? key}</span>
              <RatingBars rating={c.rating} />
            </div>
            <p className="text-muted-foreground">
              {c.reason}
              <EvidenceLinks lines={c.lines} onShowLine={onShowLine} />
            </p>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">{sc.rubric(score.rubricVersion, score.model)}</p>
    </div>
  );
}

/** Agree / Disagree with the AI score, with an optional note. Used to check the rubric. */
function RatingForm({ call }: { call: CallData }) {
  const r = m.score.rating;
  const [choice, setChoice] = useState<boolean | null>(call.myRating?.thumbsUp ?? null);
  const [note, setNote] = useState(call.myRating?.note ?? "");
  const [status, setStatus] = useState<"" | "saving" | "saved" | "error">("");
  if (!call.canRate) return <p className="text-xs text-muted-foreground">{call.myRating ? r.yours(call.myRating.thumbsUp) : r.ownersOnly}</p>;
  const save = async () => {
    if (choice === null) return;
    setStatus("saving");
    try {
      await rateCall({ data: { callId: call.id, thumbsUp: choice, note: note || undefined } });
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  };
  return (
    <div className="space-y-2 rounded-md border border-border p-2" data-testid="rating-form">
      <p className="text-xs font-medium">{r.title}</p>
      <div className="flex gap-2">
        {[true, false].map((v) => (
          <Button key={String(v)} type="button" size="sm" variant={choice === v ? "default" : "outline"} aria-pressed={choice === v} onClick={() => setChoice(v)}>
            {v ? `👍 ${r.agree}` : `👎 ${r.disagree}`}
          </Button>
        ))}
      </div>
      <textarea
        className="w-full rounded-md border border-input bg-surface p-2 shadow-sm placeholder:text-muted-foreground text-xs"
        rows={2}
        placeholder={r.note}
        aria-label={r.note}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="flex items-center gap-2">
        <Button type="button" size="sm" disabled={choice === null || status === "saving"} onClick={() => void save()}>
          {r.save}
        </Button>
        {status === "saved" && <span className="text-xs text-ok" data-testid="rating-saved">{r.saved}</span>}
        {status === "error" && <span className="text-xs text-live">!</span>}
      </div>
    </div>
  );
}

/**
 * The inbox's only follow-up action: send the call to the board. Once it is there, the board
 * owns it (assignee, note, moves); the inbox only shows the status and links across.
 */
function FollowUpControl({ call }: { call: CallData }) {
  const [busy, setBusy] = useState(false);
  if (call.followUp !== "none") {
    return (
      <span className="flex flex-wrap items-center gap-2 text-sm" data-testid="follow-up-status">
        <span>{m.followUp[call.followUp] ?? call.followUp}</span>
        {call.followUpsOn && (
          <Link to="/follow-ups" search={{ open: call.id }} className="text-primary hover:underline">
            {fm.inbox.open}
          </Link>
        )}
      </span>
    );
  }
  if (!call.canSendToFollowUps) return <span>{m.followUp.none}</span>;
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={busy}
      data-testid="send-to-follow-ups"
      onClick={async () => {
        setBusy(true);
        try {
          await setFollowUp({ data: { callId: call.id, status: "to_call_back" } });
        } finally {
          setBusy(false);
        }
      }}
    >
      {fm.inbox.send}
    </Button>
  );
}

/** A tool call between the bubbles: name, masked arguments, result, status and time. */
function ToolItem({ tool }: { tool: ToolLine }) {
  const args = Object.entries(tool.arguments ?? {})
    .map(([k, val]) => `${k}: ${JSON.stringify(val)}`)
    .join(", ");
  return (
    <li
      className={cn(
        "mx-auto max-w-[90%] rounded-md border border-dashed px-2 py-1 text-center text-xs [[data-testid=tools-tab]_&]:mx-0 [[data-testid=tools-tab]_&]:max-w-none [[data-testid=tools-tab]_&]:text-left",
        tool.status === "error" ? "border-live text-live" : tool.status === "running" ? "border-warn text-warn" : "border-border text-muted-foreground",
      )}
      data-testid="tool-line"
      data-status={tool.status}
    >
      ⚙ {tool.name}({args}){tool.resultSummary ? ` → ${tool.resultSummary}` : ""} · {tool.status === "running" ? m.tool.running : tool.status === "ok" ? m.tool.ok : m.tool.error}
      {tool.durationMs !== null && ` · ${tool.durationMs} ms`}
    </li>
  );
}
