import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle, Sheet, SheetContent } from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import { TBody, THead, Table, Td, Th, Tr } from "../../components/ui/table";
import { toast } from "../../components/ui/toaster";
import { useRegisterScreenContext } from "../../lib/assistant-context";
import { accessMessages, consoleMessages } from "../../messages/console";
import { getFeatureCatalog, getFeatureRollout, setBusinessFeature, setFeatureKillSwitch } from "../../server/fns";

/** Feature catalog (P9): adoption per feature, the platform-wide kill switch, and per-business rollout. */
export const Route = createFileRoute("/_app/console/features")({
  component: Features,
});

type Feature = Awaited<ReturnType<typeof getFeatureCatalog>>["features"][number];

function Features() {
  const f = accessMessages.features;
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["console", "catalog"], queryFn: () => getFeatureCatalog() });
  const [open, setOpen] = useState<Feature | null>(null);
  const [killing, setKilling] = useState<Feature | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["console"] });
  const data = query.data;

  useRegisterScreenContext(
    data
      ? {
          layout: open ? "catalog-table-with-rollout-drawer" : "catalog-table",
          selectedEntity: open ? { kind: "feature", id: open.key, label: open.name } : null,
          summary: {
            totalFeatures: data.features.length,
            aiAssistantOn: data.features.find((x) => x.key === "ai_assistant")?.on_count ?? 0,
            aiAssistantDefaultOn: data.features.find((x) => x.key === "ai_assistant")?.default_enabled ?? false,
          },
        }
      : null,
    [data, open],
  );
  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">{f.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{data && !data.canKill ? `${f.intro} ${f.readOnlyKill}` : f.intro}</p>
      </div>
      <Table data-testid="feature-catalog">
        <THead>
          <Tr>
            <Th>{f.columns.feature}</Th>
            <Th>{f.columns.stage}</Th>
            <Th>{f.columns.default}</Th>
            <Th>{f.columns.on}</Th>
            <Th>{f.columns.kill}</Th>
          </Tr>
        </THead>
        <TBody>
          {!data && (
            <Tr>
              <Td colSpan={5} className="py-6 text-center text-muted-foreground">
                …
              </Td>
            </Tr>
          )}
          {data?.features.map((x) => (
            <Tr key={x.key} data-testid="catalog-row" data-key={x.key}>
              <Td>
                <button type="button" className="text-left" onClick={() => setOpen(x)}>
                  <span className="block font-medium hover:text-primary hover:underline">{x.name}</span>
                  <code className="text-xs text-muted-foreground">{x.key}</code>
                </button>
              </Td>
              <Td>
                <Badge tone={x.stage === "ready" ? "neutral" : "info"}>{consoleMessages.features.stage[x.stage]}</Badge>
              </Td>
              <Td>{x.default_enabled ? f.defaultOn : f.defaultOff}</Td>
              <Td className="tabular-nums">{x.killed ? <Badge tone="live">{f.killed}</Badge> : f.onFor(x.on_count, x.businesses)}</Td>
              <Td>
                {x.killable ? (
                  <Button size="sm" variant={x.killed ? "secondary" : "destructive"} disabled={!data.canKill} onClick={() => setKilling(x)} data-testid="kill-switch">
                    {x.killed ? f.killOff : f.killOn}
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground">{f.notKillable}</span>
                )}
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
      {open && <Rollout feature={open} canManage={Boolean(data?.canManage)} onClose={() => setOpen(null)} onChanged={refresh} />}
      {killing && <KillDialog feature={killing} onClose={() => setKilling(null)} onDone={refresh} />}
    </section>
  );
}

function Rollout({ feature, canManage, onClose, onChanged }: { feature: Feature; canManage: boolean; onClose: () => void; onChanged: () => Promise<void> }) {
  const f = accessMessages.features;
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["console", "rollout", feature.key], queryFn: () => getFeatureRollout({ data: { key: feature.key } }) });
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" aria-describedby={undefined} data-testid="rollout">
        <DialogTitle className="pr-8">
          {feature.name} · {f.rollout}
        </DialogTitle>
        <p className="text-sm text-muted-foreground">{feature.description}</p>
        <p className="text-xs text-muted-foreground">{f.rolloutHelp}</p>
        <ul className="divide-y divide-border rounded-md border border-border">
          {query.data?.map((r) => (
            <li key={r.tenant_id} className="flex items-center gap-3 px-3 py-2.5">
              <Link to="/console/businesses/$tenantId" params={{ tenantId: r.tenant_id }} className="min-w-0 flex-1 truncate text-sm font-medium hover:text-primary hover:underline">
                {r.name}
              </Link>
              <span className="text-xs text-muted-foreground">{r.enabled === null ? consoleMessages.features.source.default : consoleMessages.features.source.business}</span>
              <Switch
                checked={r.effective}
                disabled={!canManage || feature.killed}
                aria-label={r.name}
                onCheckedChange={async (on) => {
                  try {
                    await setBusinessFeature({ data: { tenantId: r.tenant_id, key: feature.key, enabled: on, reason: "From the feature catalog" } });
                    await queryClient.invalidateQueries({ queryKey: ["console", "rollout", feature.key] });
                    await onChanged();
                  } catch (e) {
                    toast.error((e as Error).message);
                  }
                }}
              />
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  );
}

function KillDialog({ feature, onClose, onDone }: { feature: Feature; onClose: () => void; onDone: () => Promise<void> }) {
  const f = accessMessages.features;
  const killing = !feature.killed;
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle>{f.killTitle(killing, feature.key)}</DialogTitle>
        <DialogDescription>{f.killHelp(killing)}</DialogDescription>
        {killing && (
          <div className="space-y-1.5">
            <Label htmlFor="kill-reason">{f.reason}</Label>
            <Input id="kill-reason" className="w-full" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="kill-confirm">{f.typeKey(feature.key)}</Label>
          <Input id="kill-confirm" className="w-full font-mono" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            {accessMessages.team.cancel}
          </Button>
          <Button
            variant={killing ? "destructive" : "default"}
            disabled={busy || typed.trim() !== feature.key || (killing && !reason.trim())}
            onClick={async () => {
              setBusy(true);
              try {
                await setFeatureKillSwitch({ data: { key: feature.key, killed: killing, confirmKey: typed, reason: reason || undefined } });
                toast.success(consoleMessages.features.saved);
                onClose();
                await onDone();
              } catch (e) {
                toast.error((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {killing ? f.killOn : f.killOff}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
