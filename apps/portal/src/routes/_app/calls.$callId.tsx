import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Badge } from "../../components/ui/badge";
import { callsMessages as m } from "../../messages/calls";

interface Line {
  seq: number;
  speaker: "caller" | "agent";
  source: string;
  text: string;
}

export const Route = createFileRoute("/_app/calls/$callId")({
  component: CallPage,
});

/** A call's transcript, live over Server-Sent Events. The full inbox layout comes in I8. */
function CallPage() {
  const { callId } = Route.useParams();
  const [lines, setLines] = useState<Line[]>([]);
  const [status, setStatus] = useState("…");
  const [connection, setConnection] = useState("connecting");
  const seen = useRef(new Set<number>());

  useEffect(() => {
    // EventSource reconnects by itself and sends Last-Event-ID, so the server resumes after the last line.
    const source = new EventSource(`/api/calls/${callId}/stream`);
    source.onopen = () => setConnection("live");
    source.onerror = () => setConnection("reconnecting");
    source.addEventListener("line", (e) => {
      const line = JSON.parse((e as MessageEvent).data) as Line;
      if (seen.current.has(line.seq)) return;
      seen.current.add(line.seq);
      setLines((prev) => [...prev, line].sort((a, b) => a.seq - b.seq));
    });
    source.addEventListener("status", (e) => setStatus(JSON.parse((e as MessageEvent).data).status));
    return () => source.close();
  }, [callId]);

  return (
    <section className="space-y-3">
      <Link to="/calls" className="text-sm text-primary hover:underline">
        ← {m.title}
      </Link>
      <div className="flex items-center gap-2">
        <Badge data-testid="status">{m.status[status] ?? status}</Badge>
        <span className="text-xs text-muted-foreground" data-testid="connection">
          {connection}
        </span>
      </div>
      <ol className="space-y-2" data-testid="transcript">
        {lines.map((l) => (
          <li key={l.seq} value={l.seq} className={l.speaker === "agent" ? "mr-8 rounded-lg bg-muted p-2" : "ml-8 rounded-lg border border-border p-2"}>
            <div className="text-xs text-muted-foreground">
              {l.speaker === "agent" ? "Agent" : "Caller"}
              {l.source === "transcription" && " · transcribed"}
            </div>
            {l.text}
          </li>
        ))}
      </ol>
    </section>
  );
}
