import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { ScoreBadge } from "../../components/score";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { TBody, THead, Table, Td, Th, Tr } from "../../components/ui/table";
import { useRegisterScreenContext } from "../../lib/assistant-context";
import { formatUsd } from "../../lib/money";
import { adminMessages as m } from "../../messages/admin";
import { getAdminOverview, setActiveBusiness } from "../../server/fns";

export const Route = createFileRoute("/_app/console/businesses/")({
  component: Tenants,
});

function Tenants() {
  const t = m.tenants;
  const c = t.columns;
  const router = useRouter();
  const { shell } = Route.useRouteContext();
  const canViewAs = shell.platformPermissions.includes("tenants:view_as");
  const queryClient = useQueryClient();
  const rows = useQuery({ queryKey: ["admin", "overview"], queryFn: () => getAdminOverview(), refetchInterval: 15_000 });

  useRegisterScreenContext(
    rows.data
      ? {
          layout: "platform-overview-table",
          summary: {
            businesses: rows.data.length,
            liveCalls: rows.data.reduce((n, r) => n + r.live, 0),
            callsToday: rows.data.reduce((n, r) => n + r.calls_today, 0),
            openFollowUps: rows.data.reduce((n, r) => n + r.open_follow_ups, 0),
          },
        }
      : null,
    [rows.data],
  );

  const viewAs = async (tenantId: string, setup = false) => {
    await setActiveBusiness({ data: { tenantId } });
    queryClient.clear();
    await router.invalidate();
    await router.navigate({ to: setup ? "/setup" : "/calls" });
  };

  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold">{m.tabs.tenants}</h1>
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <Table data-testid="admin-tenants">
        <THead>
          <Tr>
            {[c.name, c.live, c.callsToday, c.minutesToday, c.costToday, c.costPerCall, c.avgScore, c.followUps, c.context, c.numbers, ""].map((h, i) => (
              <Th key={i}>{h}</Th>
            ))}
          </Tr>
        </THead>
        <TBody>
          {rows.data?.map((r) => (
            <Tr key={r.id} data-testid="admin-tenant-row">
              <Td className="font-medium">
                <Link to="/console/businesses/$tenantId" params={{ tenantId: r.id }} className="hover:text-primary hover:underline" data-testid="business-link">
                  {r.name}
                </Link>
                {r.suspended && (
                  <Badge tone="live" className="ml-2">
                    {t.suspended}
                  </Badge>
                )}
              </Td>
              <Td className="tabular-nums">{r.live > 0 ? <Badge tone="live">{r.live}</Badge> : 0}</Td>
              <Td className="tabular-nums">{r.calls_today}</Td>
              <Td className="tabular-nums">{r.minutes_today}</Td>
              <Td className="tabular-nums" data-testid="cost-today">{r.cost_today === null ? "—" : formatUsd(r.cost_today)}</Td>
              <Td className="tabular-nums">{r.costPerCall ? formatUsd(r.costPerCall) : "—"}</Td>
              <Td>{r.avg_score_30d ? <ScoreBadge score={Number(r.avg_score_30d)} /> : "—"}</Td>
              <Td className="tabular-nums">{r.open_follow_ups}</Td>
              <Td className="text-xs">
                {r.published_version ? t.published(r.published_version) : <span className="text-warn">{t.noPublished}</span>}
                {r.has_draft && <span className="text-muted-foreground"> · {t.draft}</span>}
              </Td>
              <Td className="text-xs text-muted-foreground">{r.numbers ?? "—"}</Td>
              <Td>
                {shell.platformRole === "partner" && (
                  <Button size="sm" className="mr-2" onClick={() => void viewAs(r.id, true)} data-testid={`setup-${r.id}`}>Set up business</Button>
                )}
                {canViewAs && (
                  <Button size="sm" variant="outline" onClick={() => void viewAs(r.id)} data-testid={`view-as-${r.id}`}>
                    {shell.platformRole === "partner" ? "Open business" : t.view}
                  </Button>
                )}
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
    </div>
  );
}
