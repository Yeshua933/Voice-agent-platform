import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Badge } from "../../components/ui/badge";
import { TBody, THead, Table, Td, Th, Tr } from "../../components/ui/table";
import { SignupSettings } from "../../components/console/signup-settings";
import { Button } from "../../components/ui/button";
import { toast } from "../../components/ui/toaster";
import { requestActivation, startImportedSetup, consoleGoLive, getOnboardingBoard } from "../../server/fns";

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
/** The go-live checklist (B12); the server checks it again. */
const GO_LIVE = ["owner_signed_in", "knowledge", "greeting_privacy", "plan", "phone_number", "test_call", "team"];
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en", { dateStyle: "medium" }) : "—");

function OnboardingBoard() {
  const query = useQuery({ queryKey: ["console", "onboarding"], queryFn: () => getOnboardingBoard(), refetchInterval: 60_000 });
  const queryClient = useQueryClient();
  const { shell } = Route.useRouteContext();
  const canGoLive = shell.platformPermissions.includes("tenants:create");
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
                <Td>
                  {r.stage === "live" ? (
                    canGoLive && r.canStartSetup ? (
                      <Button variant="secondary" size="sm" onClick={async () => {
                        if (!window.confirm(`Move ${r.name} to setup? Ordinary calls will be refused until the checklist passes and you choose Go live.`)) return;
                        try {
                          const result = await startImportedSetup({ data: { tenantId: r.tenantId } });
                          if (result.ok) toast.success("Setup started. Ordinary calls are blocked.");
                          else toast.error("This business is no longer eligible. Check its stage and call history.");
                          await queryClient.invalidateQueries({ queryKey: ["console", "onboarding"] });
                        } catch {
                          toast.error("Could not start setup. Refresh and try again.");
                        }
                      }}>Move to setup</Button>
                    ) : "—"
                  ) : canGoLive && GO_LIVE.every((k) => r.steps.find((s) => s.key === k)?.done) ? (
                    <Button
                      size="sm"
                      onClick={async () => {
                        const res = await consoleGoLive({ data: { tenantId: r.tenantId } });
                        if (res.ok) toast.success(`${r.name} is live`);
                        else toast.error(`Missing: ${res.missing.map((k) => STEP_NAMES[k]).join(", ")}`);
                        await queryClient.invalidateQueries({ queryKey: ["console", "onboarding"] });
                      }}
                    >
                      Go live
                    </Button>
                  ) : shell.platformRole==="partner" && !next ? (
                    <Button size="sm" onClick={async()=>{try{await requestActivation({data:{tenantId:r.tenantId}}); toast.success("Activation submitted for review");}catch{toast.error("Unable to submit. Refresh the checklist.")}}}>Request activation</Button>
                  ) : next ? (
                    STEP_NAMES[next.key]
                  ) : (
                    "—"
                  )}
                </Td>
                <Td>{day(r.updatedAt)}</Td>
              </Tr>
            );
          })}
        </TBody>
      </Table>
      {canGoLive && <SignupSettings />}
    </section>
  );
}
