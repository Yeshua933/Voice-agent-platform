import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { Badge } from "../../components/ui/badge";
import { Select } from "../../components/ui/input";
import { TBody, THead, Table, Td, Th, Tr } from "../../components/ui/table";
import { devMessages } from "../../messages/console";
import { getEvents } from "../../server/fns";

/** One call's timeline (P10): what the live updates are built from. Never the words said. */
export const Route = createFileRoute("/_app/console/events")({
  validateSearch: z.object({ callId: z.string().uuid().optional().catch(undefined) }),
  component: Events,
});

const TONE = { event: "info", line: "neutral", tool: "warn", cost: "outline", score: "ok" } as const;

function Events() {
  const e = devMessages.events;
  const { callId } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const query = useQuery({ queryKey: ["console", "events", callId], queryFn: () => getEvents({ data: { callId } }), refetchInterval: 4000 });
  const data = query.data;
  return (
    <section className="space-y-4" data-testid="events">
      <div>
        <h1 className="text-xl font-semibold">{e.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{e.intro}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Select aria-label={e.pick} value={callId ?? ""} onChange={(ev) => void navigate({ search: ev.target.value ? { callId: ev.target.value } : {} })} className="max-w-full">
          <option value="">{e.pick}</option>
          {data?.calls.map((c) => (
            <option key={c.id} value={c.id}>
              {new Date(c.started_at).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" })} · {c.tenant_name} · {c.caller ?? "—"} · {c.status}
            </option>
          ))}
        </Select>
        {data?.timeline && (
          <span className="text-sm text-muted-foreground">
            <code className="text-xs">{data.timeline.call.openai_call_id}</code> · {e.status(data.timeline.call.status)}
          </span>
        )}
      </div>
      {!data?.timeline ? (
        <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{e.none}</p>
      ) : (
        <Table>
          <THead>
            <Tr>
              <Th>{e.columns.when}</Th>
              <Th>{e.columns.kind}</Th>
              <Th>{e.columns.what}</Th>
              <Th>{e.columns.detail}</Th>
            </Tr>
          </THead>
          <TBody>
            {data.timeline.timeline.map((r, i) => (
              <Tr key={i} data-testid="timeline-row">
                <Td className="whitespace-nowrap tabular-nums text-muted-foreground">{new Date(r.at).toLocaleTimeString(undefined, { hour12: false, fractionalSecondDigits: 3 } as Intl.DateTimeFormatOptions)}</Td>
                <Td>
                  <Badge tone={TONE[r.kind as keyof typeof TONE] ?? "neutral"}>{e.kinds[r.kind] ?? r.kind}</Badge>
                </Td>
                <Td>{r.label}</Td>
                <Td>
                  <code className="break-all text-xs text-muted-foreground">{r.detail ?? ""}</code>
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      )}
    </section>
  );
}
