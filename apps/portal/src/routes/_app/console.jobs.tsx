import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { TBody, THead, Table, Td, Th, Tr } from "../../components/ui/table";
import { toast } from "../../components/ui/toaster";
import { cn } from "../../lib/utils";
import { devMessages } from "../../messages/console";
import { getJobs, retryScoreJob } from "../../server/fns";

/** Scoring queue (P10): counts by status, the latest jobs, and retry for failed ones. */
export const Route = createFileRoute("/_app/console/jobs")({
  validateSearch: z.object({ state: z.enum(["queued", "running", "done", "failed"]).optional().catch(undefined) }),
  component: Jobs,
});

const TONE = { queued: "info", running: "warn", done: "ok", failed: "live" } as const;

function Jobs() {
  const j = devMessages.jobs;
  const { state: status } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["console", "jobs", status], queryFn: () => getJobs({ data: { status } }), refetchInterval: 5000 });
  const data = query.data;
  return (
    <section className="space-y-4" data-testid="jobs">
      <div>
        <h1 className="text-xl font-semibold">{j.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{j.intro}</p>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={j.columns.status}>
        {([undefined, "queued", "running", "done", "failed"] as const).map((s) => (
          <button
            key={s ?? "all"}
            type="button"
            aria-pressed={status === s}
            onClick={() => void navigate({ search: s ? { state: s } : {} })}
            className={cn("rounded-md border px-3 py-1.5 text-sm", status === s ? "border-primary bg-primary-soft font-medium text-primary" : "border-border bg-surface text-muted-foreground hover:text-foreground")}
          >
            {s ? j.status[s] : j.all}
            {s && <span className="ml-1.5 tabular-nums">{data?.counts[s] ?? 0}</span>}
          </button>
        ))}
      </div>
      <Table>
        <THead>
          <Tr>
            {[j.columns.id, j.columns.call, j.columns.business, j.columns.status, j.columns.attempts, j.columns.error, j.columns.when, ""].map((h, i) => (
              <Th key={i}>{h}</Th>
            ))}
          </Tr>
        </THead>
        <TBody>
          {data?.rows.length === 0 && (
            <Tr>
              <Td colSpan={8} className="py-8 text-center text-muted-foreground">
                {j.none}
              </Td>
            </Tr>
          )}
          {data?.rows.map((r) => (
            <Tr key={r.id} data-testid="job-row" data-status={r.status}>
              <Td className="tabular-nums">#{r.id}</Td>
              <Td>
                <Link to="/console/events" search={{ callId: r.call_id }} className="hover:text-primary hover:underline">
                  {r.caller ?? r.call_id.slice(0, 8)}
                </Link>
              </Td>
              <Td>{r.tenant_name}</Td>
              <Td>
                <Badge tone={TONE[r.status as keyof typeof TONE] ?? "neutral"}>{j.status[r.status] ?? r.status}</Badge>
              </Td>
              <Td className="tabular-nums">{r.attempts}</Td>
              <Td className="max-w-xs truncate text-xs text-muted-foreground" title={r.last_error ?? ""}>
                {r.last_error ?? "—"}
              </Td>
              <Td className="whitespace-nowrap text-muted-foreground">{new Date(r.created_at).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" })}</Td>
              <Td>
                {r.status === "failed" && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      try {
                        await retryScoreJob({ data: { id: r.id } });
                        toast.success(j.retried);
                        await queryClient.invalidateQueries({ queryKey: ["console", "jobs"] });
                      } catch (e) {
                        toast.error((e as Error).message);
                      }
                    }}
                  >
                    {j.retry}
                  </Button>
                )}
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
    </section>
  );
}
