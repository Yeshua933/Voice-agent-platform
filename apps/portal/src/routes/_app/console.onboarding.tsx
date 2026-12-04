import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Badge } from "../../components/ui/badge";
import { TBody, THead, Table, Td, Th, Tr } from "../../components/ui/table";
import { getOnboardingBoard } from "../../server/fns";

/** Onboarding (billing plan B10): every business by stage, stuck ones first. */
export const Route = createFileRoute("/_app/console/onboarding")({
  component: OnboardingBoard,
});

const STEP_NAMES: Record<string, string> = {
  business_added: "Added",
  owner_signed_in: "Owner signed in",
  knowledge: "Knowledge published",
  greeting_privacy: "Privacy notice",
  plan: "Plan",
  phone_number: "Number",
  test_call: "Test call",
  team: "Team",
};
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en", { dateStyle: "medium" }) : "—");

function OnboardingBoard() {
  const query = useQuery({ queryKey: ["console", "onboarding"], queryFn: () => getOnboardingBoard(), refetchInterval: 60_000 });
  const rows = query.data;
  if (!rows) return <p className="text-muted-foreground">…</p>;
  const setup = rows.filter((r) => r.stage === "setup");
  return (
    <section className="max-w-5xl space-y-4" data-testid="onboarding-board">
      <div>
        <h1 className="text-xl font-semibold">Onboarding</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Businesses setting up, and those already live. Each step ticks itself from the business's data. A business is stuck when no step has changed for three days.
        </p>
        <p className="mt-1 text-sm">
          {setup.length} setting up · {setup.filter((r) => r.stuck).length} stuck · {rows.length - setup.length} live
        </p>
      </div>
      <Table>
        <THead>
          <Tr>
            <Th>Business</Th>
            <Th>Stage</Th>
            <Th>Progress</Th>
            <Th>Next step</Th>
            <Th>Last change</Th>
          </Tr>
        </THead>
        <TBody>
          {rows.map((r) => {
            const next = r.steps.find((s) => !s.done);
            return (
              <Tr key={r.tenantId} data-tenant={r.tenantId}>
                <Td>
                  <Link to="/console/businesses/$tenantId" params={{ tenantId: r.tenantId }} className="font-medium text-primary hover:underline">
                    {r.name}
                  </Link>
                </Td>
                <Td>
                  {r.stage === "live" ? <Badge tone="ok">Live</Badge> : r.stuck ? <Badge tone="live">Stuck</Badge> : <Badge tone="info">Setting up</Badge>}
                </Td>
                <Td className="tabular-nums">
                  {r.done} / {r.total}
                </Td>
                <Td>{r.stage === "live" ? "—" : next ? STEP_NAMES[next.key] : "Ready to go live"}</Td>
                <Td>{day(r.updatedAt)}</Td>
              </Tr>
            );
          })}
        </TBody>
      </Table>
    </section>
  );
}
