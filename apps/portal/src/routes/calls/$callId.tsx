import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

interface Line {
  seq: number;
  speaker: "caller" | "agent";
  source: string;
  text: string;
}

export const Route = createFileRoute("/calls/$callId")({
  component: CallPage,
});

/** Spike page: the call's transcript, live over Server-Sent Events. The real inbox is I8. */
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
    <main>
      <p>
        <Link to="/">← Calls</Link>
      </p>
      <h1>Call</h1>
      <p>
        Status: <strong data-testid="status">{status}</strong> · connection: <span data-testid="connection">{connection}</span>
      </p>
      <ol data-testid="transcript">
        {lines.map((l) => (
          <li key={l.seq} value={l.seq}>
            <strong>{l.speaker === "agent" ? "Agent" : "Caller"}</strong>
            {l.source === "transcription" && <small> (transcribed)</small>}: {l.text}
          </li>
        ))}
      </ol>
    </main>
  );
}
