import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "../../components/ui/dialog";
import { Input, Select, Textarea } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import { toast } from "../../components/ui/toaster";
import { formatMxn } from "../../lib/money";
import { planMessages as m, providerMessages as pm } from "../../messages/console";
import { checkBillingProvider, getBillingProvider, getPlans, savePlanFn, syncBillingPlans } from "../../server/fns";

/** Plans catalog (billing plan B1): prices, minutes and features as data. */
export const Route = createFileRoute("/_app/console/plans")({
  component: Plans,
});

type Data = Awaited<ReturnType<typeof getPlans>>;
type Plan = Data["plans"][number];

const BLANK: Plan = {
  key: "",
  name: "",
  description: "",
  priceMxn: "0",
  includedMinutes: 100,
  overageMxnPerMinute: "0",
  defaultExtraMinutesLimit: 100,
  maxNumbers: 1,
  maxSeats: 3,
  trialDays: 14,
  trialMinutes: 60,
  active: true,
  public: false,
  placeholder: true,
  sort: 10,
  createdAt: "",
  features: {},
  businesses: 0,
};

function Plans() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["console", "plans"], queryFn: () => getPlans() });
  const [editing, setEditing] = useState<{ plan: Plan; isNew: boolean } | null>(null);
  const data = query.data;
  if (!data) return <p className="text-muted-foreground">…</p>;
  return (
    <section className="space-y-4" data-testid="plans">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold">{m.title}</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{m.intro}</p>
        </div>
        {data.canEdit && (
          <Button onClick={() => setEditing({ plan: BLANK, isNew: true })}>
            <Plus />
            {m.add}
          </Button>
        )}
      </div>
      {data.canEdit && <ProviderCard plans={data.plans} />}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.plans.map((p) => (
          <Card key={p.key} className="flex flex-col gap-3 p-5" data-testid="plan-card" data-key={p.key}>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold">{p.name}</h2>
              <code className="text-xs text-muted-foreground">{p.key}</code>
              {p.placeholder && <Badge tone="warn">{m.placeholder}</Badge>}
              {!p.public && <Badge tone="neutral">{m.private}</Badge>}
              {!p.active && <Badge tone="live">{m.inactive}</Badge>}
            </div>
            <p className="text-sm text-muted-foreground">{p.description}</p>
            <div className="text-2xl font-semibold tabular-nums">
              {formatMxn(p.priceMxn)}
              <span className="text-sm font-normal text-muted-foreground">{m.perMonth}</span>
            </div>
            <ul className="space-y-1 text-sm">
              <li>{m.minutes(p.includedMinutes)}</li>
              <li>{m.extra(formatMxn(p.overageMxnPerMinute))}</li>
              <li className="text-muted-foreground">{m.extraLimit(p.defaultExtraMinutesLimit)}</li>
              <li className="text-muted-foreground">{m.trial(p.trialDays, p.trialMinutes)}</li>
              <li className="text-muted-foreground">{m.limits(p.maxNumbers, p.maxSeats)}</li>
            </ul>
            <div className="flex flex-wrap gap-1.5">
              {data.features
                .filter((f) => p.features[f.key])
                .map((f) => (
                  <Badge key={f.key} tone="info">
                    {f.name}
                  </Badge>
                ))}
            </div>
            <div className="mt-auto flex items-center justify-between pt-2 text-sm text-muted-foreground">
              <span>{m.businesses(p.businesses)}</span>
              {data.canEdit && (
                <Button size="sm" variant="secondary" onClick={() => setEditing({ plan: p, isNew: false })}>
                  {m.edit}
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>
      {editing && (
        <PlanDialog
          plan={editing.plan}
          isNew={editing.isNew}
          features={data.features}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await queryClient.invalidateQueries({ queryKey: ["console"] });
          }}
        />
      )}
    </section>
  );
}

function PlanDialog({ plan, isNew, features, onClose, onSaved }: { plan: Plan; isNew: boolean; features: Data["features"]; onClose: () => void; onSaved: () => Promise<void> }) {
  const [v, setV] = useState(plan);
  const [busy, setBusy] = useState(false);
  const priceChanged = !isNew && (v.priceMxn !== plan.priceMxn || v.overageMxnPerMinute !== plan.overageMxnPerMinute || v.includedMinutes !== plan.includedMinutes);
  const text = (key: keyof Plan, type = "text") => (
    <div className="space-y-1.5" key={key}>
      <Label htmlFor={`plan-${key}`}>{m.fields[key]}</Label>
      <Input id={`plan-${key}`} type={type} className="w-full" value={String(v[key])} disabled={key === "key" && !isNew} onChange={(e) => setV({ ...v, [key]: type === "number" ? Number(e.target.value) : e.target.value })} />
    </div>
  );
  const toggle = (key: "active" | "public" | "placeholder") => (
    <label key={key} className="flex items-center gap-3 text-sm">
      <Switch checked={v[key]} onCheckedChange={(on) => setV({ ...v, [key]: on })} aria-label={m.fields[key]} />
      {m.fields[key]}
    </label>
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogTitle>{isNew ? m.newTitle : m.editTitle(plan.name)}</DialogTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          {text("key")}
          {text("name")}
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="plan-description">{m.fields.description}</Label>
            <Textarea id="plan-description" className="w-full" rows={2} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
          </div>
          {text("priceMxn")}
          {text("includedMinutes", "number")}
          {text("overageMxnPerMinute")}
          {text("defaultExtraMinutesLimit", "number")}
          {text("trialDays", "number")}
          {text("trialMinutes", "number")}
          {text("maxNumbers", "number")}
          {text("maxSeats", "number")}
          {text("sort", "number")}
        </div>
        <div className="space-y-2">{(["active", "public", "placeholder"] as const).map(toggle)}</div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">{m.features}</legend>
          {features.map((f) => (
            <div key={f.key} className="flex items-center justify-between gap-3 text-sm">
              <span>
                {f.name} <code className="text-xs text-muted-foreground">{f.key}</code>
              </span>
              <Select
                aria-label={f.name}
                className="h-8"
                value={v.features[f.key] === undefined ? "" : v.features[f.key] ? "on" : "off"}
                onChange={(e) => {
                  const next = { ...v.features };
                  if (e.target.value === "") delete next[f.key];
                  else next[f.key] = e.target.value === "on";
                  setV({ ...v, features: next });
                }}
              >
                <option value="">{m.featureState.default}</option>
                <option value="on">{m.featureState.on}</option>
                <option value="off">{m.featureState.off}</option>
              </Select>
            </div>
          ))}
        </fieldset>
        {priceChanged && plan.businesses > 0 && <DialogDescription className="rounded-md bg-warn/10 p-3 text-warn">{m.priceNote}</DialogDescription>}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            {m.cancel}
          </Button>
          <Button
            disabled={busy || !v.key || !v.name}
            onClick={async () => {
              setBusy(true);
              try {
                const { createdAt: _c, businesses: _b, ...input } = v;
                await savePlanFn({ data: input });
                toast.success(m.saved);
                await onSaved();
              } catch (e) {
                toast.error((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
            data-testid="save-plan"
          >
            {m.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type Check = Awaited<ReturnType<typeof checkBillingProvider>>;
type SyncResult = Awaited<ReturnType<typeof syncBillingPlans>>;

/** Billing provider (B4): which provider, plans synced to it, and a keys-and-webhook check. */
function ProviderCard({ plans }: { plans: Plan[] }) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["console", "billing-provider"], queryFn: () => getBillingProvider() });
  const [check, setCheck] = useState<Check | null>(null);
  const [sync, setSync] = useState<SyncResult | null>(null);
  const [busy, setBusy] = useState<"check" | "sync" | null>(null);
  const data = query.data;
  if (!data) return null;
  const run = async <T,>(kind: "check" | "sync", fn: () => Promise<T>, done: (r: T) => void) => {
    setBusy(kind);
    try {
      done(await fn());
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const outOfDate = data.synced.filter((r) => plans.find((p) => p.key === r.planKey && Number(p.priceMxn) !== Number(r.amountMxn)));
  const Flag = ({ ok, yes, no }: { ok: boolean; yes: string; no: string }) => <Badge tone={ok ? "ok" : "live"}>{ok ? yes : no}</Badge>;
  return (
    <Card className="space-y-3 p-5" data-testid="billing-provider">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold">{pm.title}</h2>
        {data.provider && <Badge tone={data.provider === "stripe_live" ? "warn" : "neutral"}>{pm.providers[data.provider]}</Badge>}
      </div>
      {data.error ? (
        <p className="text-sm text-live">{data.error}</p>
      ) : (
        <>
          <p className="max-w-3xl text-sm text-muted-foreground">{pm.intro}</p>
          <p className="text-sm">
            {pm.synced(data.synced.length)}
            {outOfDate.map((r) => (
              <span key={r.planKey} className="ml-2 text-warn">
                {r.planKey}: {pm.outOfDate}
              </span>
            ))}
          </p>
          <p className="text-xs text-muted-foreground">
            Webhook: <code>{data.webhookUrl}</code>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => run("check", () => checkBillingProvider(), setCheck)}>
              {pm.check}
            </Button>
            <Button
              size="sm"
              disabled={busy !== null}
              onClick={() =>
                run("sync", () => syncBillingPlans(), async (r) => {
                  setSync(r);
                  toast.success(pm.syncDone(r.plans.filter((p) => p.action !== "unchanged" && p.action !== "skipped").length));
                  await queryClient.invalidateQueries({ queryKey: ["console", "billing-provider"] });
                })
              }
            >
              {pm.sync}
            </Button>
          </div>
          {check && (
            <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="provider-check">
              <Flag ok={check.keyOk} yes={pm.keyOk} no={pm.keyBad} />
              <Flag ok={check.webhookRegistered} yes={pm.webhookRegistered} no={pm.webhookNotRegistered} />
              <Flag ok={check.webhookReachable} yes={pm.webhookReachable} no={pm.webhookUnreachable} />
              {check.account && <span className="text-muted-foreground">{check.account}</span>}
              {check.errors.map((e) => (
                <p key={e} className="w-full text-xs text-live">
                  {e}
                </p>
              ))}
            </div>
          )}
          {sync && (
            <ul className="space-y-0.5 text-sm" data-testid="provider-sync">
              {sync.plans.map((p) => (
                <li key={p.planKey}>
                  <code>{p.planKey}</code>: {pm.actions[p.action]}
                  {p.reason && <span className="text-muted-foreground"> ({p.reason})</span>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}
