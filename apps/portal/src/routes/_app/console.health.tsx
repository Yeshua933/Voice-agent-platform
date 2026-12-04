import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { adminMessages as m } from "../../messages/admin";
import { getAdminHealth } from "../../server/fns";

export const Route = createFileRoute("/_app/console/health")({
  component: Health,
});

function Health() {
  const h = m.health;
  const q = useQuery({ queryKey: ["admin", "health"], queryFn: () => getAdminHealth(), refetchInterval: 15_000 });
  const d = q.data;
  const rows: Array<[string, number | undefined, boolean]> = [
    [h.stuck, d?.stuck, (d?.stuck ?? 0) > 0],
    [h.queued, d?.queued, (d?.queued ?? 0) > 20],
    [h.running, d?.running, false],
    [h.failed, d?.failed, (d?.failed ?? 0) > 0],
    [h.errors, d?.errors_24h, (d?.errors_24h ?? 0) > 0],
    [h.abandoned, d?.abandoned_24h, (d?.abandoned_24h ?? 0) > 0],
  ];
  return (
    <div className="max-w-xl space-y-3" data-testid="admin-health">
      <h1 className="text-xl font-semibold">{m.tabs.health}</h1>
      <p className="text-sm text-muted-foreground">{h.intro}</p>
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
        <dt>{h.agent}</dt>
        <dd>
          {d && (
            <Badge className={d.agent === "up" ? "border-ok text-ok" : "border-live text-live"} title={d.agentUrl}>
              {d.agent === "up" ? h.up : h.down}
            </Badge>
          )}
        </dd>
        {rows.map(([label, value, bad]) => (
          <div key={label} className="contents">
            <dt>{label}</dt>
            <dd className={bad ? "font-semibold text-live tabular-nums" : "tabular-nums"}>{value ?? "…"}</dd>
          </div>
        ))}
      </dl>
      <Button size="sm" variant="outline" onClick={() => void q.refetch()}>
        {h.refresh}
      </Button>
    </div>
  );
}
