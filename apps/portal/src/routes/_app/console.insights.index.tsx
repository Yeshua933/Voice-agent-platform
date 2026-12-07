import { createFileRoute } from "@tanstack/react-router";
import { Panel, ShareBar, Stat, industryName, pct, useInsights } from "../../components/console/insights";
import { TBody, THead, Table, Td, Th, Tr } from "../../components/ui/table";

export const Route = createFileRoute("/_app/console/insights/")({ component: Overview });

/** Headline numbers, the weekly trend and the split by type of business. */
function Overview() {
  const { data } = useInsights();
  if (!data) return <p className="text-muted-foreground">…</p>;
  const t = data.totals;
  const max = Math.max(1, ...data.weeks.map((w) => w.calls));
  const byIndustry = new Map<string, { customers: number; calls: number; unanswered: number; open: number }>();
  for (const c of data.customers) {
    const k = c.industry ?? "unset";
    const g = byIndustry.get(k) ?? { customers: 0, calls: 0, unanswered: 0, open: 0 };
    g.customers++;
    g.calls += c.calls;
    g.unanswered += c.callsUnanswered;
    g.open += c.openTopics;
    byIndustry.set(k, g);
  }
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Calls" value={t.calls} note={`${t.customers} customers, last ${data.days} days`} />
        <Stat label="Calls with an unanswered question" value={`${pct(t.callsUnanswered, t.calls)}%`} note={`${t.callsUnanswered} calls`} tone={pct(t.callsUnanswered, t.calls) >= 20 ? "warn" : undefined} />
        <Stat label="Open topics" value={t.openTopics} note={`${t.reopenedTopics} asked again after an answer`} tone={t.openTopics ? "warn" : undefined} />
        <Stat label="Answered topics" value={t.answeredTopics} note={t.avgDaysToAnswer !== null ? `${t.avgDaysToAnswer} days to answer on average` : "None answered yet"} tone="ok" />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Calls per week" help="All customers, last 8 weeks. The shaded part had an unanswered question." testId="weekly-trend">
          {data.weeks.length === 0 ? (
            <p className="text-sm text-muted-foreground">No calls yet.</p>
          ) : (
            <ul className="space-y-2">
              {data.weeks.map((w) => (
                <li key={w.week} className="grid grid-cols-[5.5rem_1fr_4.5rem] items-center gap-2 text-xs">
                  <span className="text-muted-foreground">{w.week}</span>
                  <div className="h-3 overflow-hidden rounded-sm bg-muted" title={`${w.calls} calls, ${w.unanswered} with an unanswered question`}>
                    <div className="flex h-full" style={{ width: `${(w.calls / max) * 100}%` }}>
                      <div className="h-full bg-warn" style={{ width: `${pct(w.unanswered, w.calls)}%` }} />
                      <div className="h-full flex-1 bg-primary" />
                    </div>
                  </div>
                  <span className="text-right tabular-nums">
                    {w.calls} · {pct(w.unanswered, w.calls)}%
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-primary" aria-hidden /> Answered fully
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-warn" aria-hidden /> Had an unanswered question
            </span>
          </div>
        </Panel>
        <Panel title="By type of business" help="Where unanswered questions cluster." testId="by-industry">
          <Table>
            <THead>
              <Tr>
                <Th>Type</Th>
                <Th className="text-right">Customers</Th>
                <Th className="text-right">Calls</Th>
                <Th>Unanswered</Th>
                <Th className="text-right">Open topics</Th>
              </Tr>
            </THead>
            <TBody>
              {[...byIndustry.entries()]
                .sort((a, b) => b[1].calls - a[1].calls)
                .map(([k, g]) => (
                  <Tr key={k}>
                    <Td>{industryName(k)}</Td>
                    <Td className="text-right tabular-nums">{g.customers}</Td>
                    <Td className="text-right tabular-nums">{g.calls}</Td>
                    <Td>
                      <ShareBar value={pct(g.unanswered, g.calls)} tone="warn" />
                    </Td>
                    <Td className="text-right tabular-nums">{g.open}</Td>
                  </Tr>
                ))}
            </TBody>
          </Table>
        </Panel>
      </div>
    </div>
  );
}
