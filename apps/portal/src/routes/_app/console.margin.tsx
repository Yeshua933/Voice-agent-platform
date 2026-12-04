import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { TBody, THead, Table, Td, Th, Tr } from "../../components/ui/table";
import { formatMxn, formatUsd } from "../../lib/money";
import { cn } from "../../lib/utils";
import { marginMessages as m } from "../../messages/console";
import { getMargin } from "../../server/fns";

/** Revenue against cost per business and month (billing plan B6), to check prices against real usage. */
export const Route = createFileRoute("/_app/console/margin")({
  component: Margin,
});

function Margin() {
  const query = useQuery({ queryKey: ["console", "margin"], queryFn: () => getMargin() });
  const data = query.data;
  if (!data) return <p className="text-muted-foreground">…</p>;
  const rows = data.rows.filter((r) => r.revenueMxn !== 0 || r.costUsd !== 0 || r.refundsMxn !== 0);
  const c = m.columns;
  return (
    <section className="max-w-5xl space-y-4" data-testid="margin">
      <div>
        <h1 className="text-xl font-semibold">{m.title}</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{m.intro(data.rate.toFixed(2))}</p>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{m.empty}</p>
      ) : (
        <Table>
          <THead>
            <Tr>
              <Th>{c.month}</Th>
              <Th>{c.business}</Th>
              <Th className="text-right">{c.revenue}</Th>
              <Th className="text-right">{c.refunds}</Th>
              <Th className="text-right">{c.cost}</Th>
              <Th className="text-right">{c.costMxn}</Th>
              <Th className="text-right">{c.margin}</Th>
            </Tr>
          </THead>
          <TBody>
            {rows.map((r) => (
              <Tr key={`${r.month}-${r.tenantId}`} data-testid="margin-row" data-tenant={r.tenantId}>
                <Td>{r.month}</Td>
                <Td>{r.name}</Td>
                <Td className="text-right tabular-nums">{formatMxn(r.revenueMxn)}</Td>
                <Td className="text-right tabular-nums">{r.refundsMxn > 0 ? formatMxn(r.refundsMxn) : "—"}</Td>
                <Td className="text-right tabular-nums">{formatUsd(String(r.costUsd))}</Td>
                <Td className="text-right tabular-nums">{formatMxn(r.costMxn)}</Td>
                <Td className={cn("text-right font-medium tabular-nums", r.marginMxn < 0 ? "text-live" : "text-ok")}>{formatMxn(r.marginMxn)}</Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      )}
    </section>
  );
}
