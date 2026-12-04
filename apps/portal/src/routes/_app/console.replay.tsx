import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { PlayCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { SettingsSection } from "../../components/patterns/settings";
import { Button } from "../../components/ui/button";
import { Select } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { toast } from "../../components/ui/toaster";
import { devMessages } from "../../messages/console";
import { getReplayOptions, runReplay } from "../../server/fns";

/** Replay (P10): a fake call through a private agent and the fake OpenAI server. Development only. */
export const Route = createFileRoute("/_app/console/replay")({
  component: Replay,
});

function Replay() {
  const r = devMessages.replay;
  const query = useQuery({ queryKey: ["console", "replay"], queryFn: () => getReplayOptions() });
  const data = query.data;
  const [fixture, setFixture] = useState("qa");
  const [tenantId, setTenantId] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ callId: string; tenantId: string } | null>(null);
  useEffect(() => {
    if (data && !tenantId) setTenantId(data.businesses.find((b) => b.id === "demo" && b.number)?.id ?? data.businesses.find((b) => b.number)?.id ?? "");
  }, [data, tenantId]);
  if (!data) return <p className="text-muted-foreground">…</p>;
  return (
    <section className="max-w-3xl space-y-4" data-testid="replay">
      <h1 className="text-xl font-semibold">{r.title}</h1>
      <SettingsSection
        title={r.title}
        description={data.available ? r.intro : `${r.intro} ${r.unavailable}`}
        footer={
          <>
            {result && (
              <Link to="/console/events" search={{ callId: result.callId }} className="mr-auto text-sm font-medium text-primary hover:underline" data-testid="replay-result">
                {r.open}
              </Link>
            )}
            <Button
              disabled={!data.available || busy || !tenantId}
              onClick={async () => {
                setBusy(true);
                setResult(null);
                try {
                  const res = await runReplay({ data: { fixture, tenantId } });
                  setResult({ callId: res.callId, tenantId });
                  toast.success(r.done);
                } catch (e) {
                  toast.error((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
              data-testid="run-replay"
            >
              <PlayCircle />
              {busy ? r.running : r.run}
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="replay-fixture">{r.fixture}</Label>
            <Select id="replay-fixture" className="w-full" value={fixture} onChange={(e) => setFixture(e.target.value)} disabled={!data.available}>
              {data.fixtures.map((f) => (
                <option key={f} value={f}>
                  {r.fixtures[f] ?? f}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="replay-business">{r.business}</Label>
            <Select id="replay-business" className="w-full" value={tenantId} onChange={(e) => setTenantId(e.target.value)} disabled={!data.available}>
              {data.businesses.map((b) => (
                <option key={b.id} value={b.id} disabled={!b.number}>
                  {b.name} {b.number ? `(${b.number})` : `(${r.noNumber})`}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </SettingsSection>
    </section>
  );
}
