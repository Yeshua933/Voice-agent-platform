import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { KIND_NAMES, Panel, ShareBar, industryName, pct, useInsights } from "../../components/console/insights";
import { Select } from "../../components/ui/input";
import { TBody, THead, Table, Td, Th, Tr } from "../../components/ui/table";

export const Route = createFileRoute("/_app/console/insights/topics")({ component: Topics });

/** What callers ask that agents cannot answer, by type of business: candidates for templates. */
function Topics() {
  const { data } = useInsights();
  const [industry, setIndustry] = useState<string | null>(null);
  if (!data) return <p className="text-muted-foreground">…</p>;
  const industries = data.industries.filter((i) => i.calls > 0 || data.kinds.some((k) => k.industry === i.industry));
  const current = industry ?? industries.sort((a, b) => b.calls - a.calls)[0]?.industry ?? "unset";
  const info = data.industries.find((i) => i.industry === current);
  const rows = data.kinds.filter((k) => k.industry === current);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Select aria-label="Type of business" value={current} onChange={(e) => setIndustry(e.target.value)} data-testid="topics-industry">
          {industries.map((i) => (
            <option key={i.industry} value={i.industry}>
              {industryName(i.industry)}
            </option>
          ))}
        </Select>
        {info && (
          <span className="text-sm text-muted-foreground">
            {info.customers} customer{info.customers === 1 ? "" : "s"} · {info.calls} calls in the last {data.days} days
          </span>
        )}
      </div>
      <Panel
        title="Unanswered questions by topic"
        help="Each row is a kind of question agents could not answer. Many customers with the same gap means a template or a default answer would help them all."
        testId="topic-kinds"
      >
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No unanswered questions for this type of business in this range.</p>
        ) : (
          <Table>
            <THead>
              <Tr>
                <Th>Topic</Th>
                <Th>Share of calls</Th>
                <Th className="text-right">Calls</Th>
                <Th className="text-right">Customers asked</Th>
                <Th className="text-right">Customers answered</Th>
                <Th>Signal</Th>
              </Tr>
            </THead>
            <TBody>
              {rows.map((r) => {
                const share = pct(r.calls, info?.calls ?? 0);
                const unanswered = r.customers - r.answered_customers;
                return (
                  <Tr key={r.kind} data-testid="topic-kind-row">
                    <Td className="font-medium">{KIND_NAMES[r.kind] ?? r.kind}</Td>
                    <Td>
                      <ShareBar value={share} tone={share >= 20 ? "warn" : "primary"} />
                    </Td>
                    <Td className="text-right tabular-nums">{r.calls}</Td>
                    <Td className="text-right tabular-nums">
                      {r.customers} of {info?.customers ?? r.customers}
                    </Td>
                    <Td className="text-right tabular-nums">{r.answered_customers}</Td>
                    <Td className="text-xs text-muted-foreground">
                      {r.kind === "other" ? "Mixed questions: review in each customer" : unanswered >= 2 ? `Template candidate: ${unanswered} customers still unanswered` : unanswered === 1 ? "One customer to help" : "Covered"}
                    </Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        )}
      </Panel>
    </div>
  );
}
