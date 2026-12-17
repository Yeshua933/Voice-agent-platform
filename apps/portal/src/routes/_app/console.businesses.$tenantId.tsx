import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { AsideSection, RecordHeader, RecordLayout, type RecordTab } from "../../components/patterns/record-page";
import { BusinessBilling } from "../../components/console/business-billing";
import { BusinessNumbers } from "../../components/console/business-numbers";
import { ScoreBadge } from "../../components/score";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import { TBody, THead, Table, Td, Th, Tr } from "../../components/ui/table";
import { toast } from "../../components/ui/toaster";
import { ROLE_LABELS } from "../../lib/access";
import { formatUsd } from "../../lib/money";
import { cn } from "../../lib/utils";
import { consoleMessages as m, planMessages as pm } from "../../messages/console";
import { Select } from "../../components/ui/input";
import { formatMxn } from "../../lib/money";
import {
  getConsoleAudit,
  getConsoleBusiness,
  getConsoleFeatures,
  getConsoleMembers,
  recoverBusinessOwner,
  getConsoleUsage,
  getBusinessPlan,
  getPlans,
  compBusinessPlan,
  setActiveBusiness,
  setBusinessFeature,
  setBusinessSuspended,
} from "../../server/fns";

/** One business in the admin console (P8): record page with a tab per concern. */
export const Route = createFileRoute("/_app/console/businesses/$tenantId")({
  component: BusinessPage,
});

type Business = Awaited<ReturnType<typeof getConsoleBusiness>>;
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

function BusinessPage() {
  const { tenantId } = Route.useParams();
  const { shell } = Route.useRouteContext();
  const canCreate = shell.platformPermissions.includes("tenants:create");
  const router = useRouter();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["console", "business", tenantId], queryFn: () => getConsoleBusiness({ data: { tenantId } }) });
  const [tab, setTab] = useState("overview");
  const [sheet, setSheet] = useState(false);
  const b = query.data;
  if (query.isError) return <p className="text-muted-foreground">Not found.</p>;
  if (!b) return <p className="text-muted-foreground">…</p>;

  const tabs: RecordTab[] = [
    { value: "overview", label: m.tabs.overview },
    { value: "features", label: m.tabs.features },
    { value: "users", label: m.tabs.users },
    ...(b.can.usage ? [{ value: "usage", label: m.tabs.usage }] : []),
    ...(b.can.usage ? [{ value: "billing", label: m.tabs.billing }] : []),
    ...(b.can.audit ? [{ value: "audit", label: m.tabs.audit }] : []),
    ...(b.can.suspend ? [{ value: "danger", label: m.tabs.danger }] : []),
  ];
  const current = tabs.some((t) => t.value === tab) ? tab : "overview";
  const viewAs = async () => {
    await setActiveBusiness({ data: { tenantId } });
    queryClient.clear();
    await router.invalidate();
    await router.navigate({ to: "/calls" });
  };

  return (
    <RecordLayout
      header={
        <RecordHeader
          back={
            <Button variant="ghost" size="icon-sm" asChild>
              <Link to="/console/businesses" aria-label={m.back}>
                <ArrowLeft />
              </Link>
            </Button>
          }
          title={b.name}
          facts={<Badge tone={b.suspendedAt ? "live" : "ok"} data-testid="business-status">{b.suspendedAt ? m.status.suspended : m.status.active}</Badge>}
          actions={
            b.can.viewAs && (
              <Button variant="secondary" size="sm" onClick={() => void viewAs()}>
                {m.viewAs}
              </Button>
            )
          }
        />
      }
      tabs={tabs}
      tab={current}
      onTabChange={setTab}
      aside={<Facts b={b} />}
      asideTitle={m.facts.title}
      detailsOpen={sheet}
      onDetailsOpenChange={setSheet}
      detailsButton={m.facts.title}
      closeLabel={m.features.cancel}
    >
      <div className="h-full overflow-y-auto py-4">
        {current === "overview" && (
          <div className="space-y-4">
            {shell.platformRole!=="partner" && <PlanCard tenantId={tenantId} />}
            <BusinessNumbers tenantId={tenantId} numbers={b.numbers} canManage={canCreate} />
            <Overview b={b} />
          </div>
        )}
        {current === "features" && <Features tenantId={tenantId} canManage={b.can.manageFeatures} />}
        {current === "users" && <Users tenantId={tenantId} canCreate={canCreate} />}
        {current === "usage" && <Usage tenantId={tenantId} />}
        {current === "billing" && <BusinessBilling tenantId={tenantId} />}
        {current === "audit" && <Audit tenantId={tenantId} />}
        {current === "danger" && <Danger b={b} onDone={() => queryClient.invalidateQueries({ queryKey: ["console"] })} />}
      </div>
    </RecordLayout>
  );
}

function Facts({ b }: { b: Business }) {
  const f = m.facts;
  const rows: Array<[string, React.ReactNode]> = [
    [f.id, <code key="id" className="text-xs">{b.id}</code>],
    [f.timezone, b.timezone],
    [f.created, when(b.createdAt)],
    [f.retention, f.days(b.retentionDays)],
    [f.numbers, b.numbers.map((n) => n.e164).join(", ") || "—"],
    ...(b.suspendedAt ? ([[f.suspended, when(b.suspendedAt)], [f.reason, b.suspendedReason ?? "—"]] as Array<[string, string]>) : []),
  ];
  return (
    <AsideSection title={f.title}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="min-w-0 break-words">{v}</dd>
          </div>
        ))}
      </dl>
    </AsideSection>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Card className="p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{children}</div>
    </Card>
  );
}

function Overview({ b }: { b: Business }) {
  const o = m.overview;
  const t = b.today;
  if (!t) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="business-overview">
      <Stat label={o.live}>{t.live}</Stat>
      <Stat label={o.callsToday}>{t.calls_today}</Stat>
      <Stat label={o.minutesToday}>{t.minutes_today}</Stat>
      {b.can.usage && <Stat label={o.costToday}>{t.cost_today === null ? "—" : formatUsd(t.cost_today)}</Stat>}
      <Stat label={o.avgScore}>{t.avg_score_30d ? <ScoreBadge score={Number(t.avg_score_30d)} className="text-base" /> : "—"}</Stat>
      <Stat label={o.followUps}>{t.open_follow_ups}</Stat>
      <Stat label={o.context}>
        <span className="text-base">{t.published_version ? o.published(t.published_version) : o.none}</span>
        {t.has_draft && <span className="ml-2 text-xs font-normal text-warn">{o.draft}</span>}
      </Stat>
    </div>
  );
}

function Features({ tenantId, canManage }: { tenantId: string; canManage: boolean }) {
  const f = m.features;
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["console", "features", tenantId], queryFn: () => getConsoleFeatures({ data: { tenantId } }) });
  const [pending, setPending] = useState<{ key: string; name: string; on: boolean } | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="max-w-3xl space-y-3">
      <p className="text-sm text-muted-foreground">{canManage ? f.intro : `${f.intro} ${f.readOnly}`}</p>
      <ul className="divide-y divide-border rounded-lg border border-border bg-surface" data-testid="feature-list">
        {query.data?.map((x) => {
          const source = x.killed ? f.source.killed : x.override !== null ? f.source.business : x.planEnabled !== null ? f.source.plan : f.source.default;
          return (
            <li key={x.key} className="flex items-start gap-4 p-4" data-testid="feature-row" data-key={x.key}>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">{x.name}</span>
                  <code className="text-xs text-muted-foreground">{x.key}</code>
                  {x.stage !== "ready" && <Badge tone="info">{f.stage[x.stage]}</Badge>}
                </div>
                <p className="text-sm text-muted-foreground">{x.description}</p>
                <p className={cn("text-xs", x.killed ? "text-live" : "text-muted-foreground")}>
                  {source}
                  {x.updatedBy && x.updatedAt && ` · ${f.changedBy(x.updatedBy, when(x.updatedAt))}`}
                  {x.reason && ` · “${x.reason}”`}
                </p>
              </div>
              <Switch
                checked={x.effective}
                disabled={!canManage || x.killed}
                onCheckedChange={(on) => {
                  setReason("");
                  setPending({ key: x.key, name: x.name, on });
                }}
                aria-label={x.name}
              />
            </li>
          );
        })}
      </ul>
      <Dialog open={pending !== null} onOpenChange={(o) => !o && setPending(null)}>
        <DialogContent>
          <DialogTitle>{pending ? f.confirmTitle(pending.on, pending.name) : ""}</DialogTitle>
          <DialogDescription>{f.confirmHelp}</DialogDescription>
          <div className="space-y-1.5">
            <Label htmlFor="feature-reason">{f.reason}</Label>
            <Input id="feature-reason" className="w-full" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={f.reasonPlaceholder} />
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setPending(null)}>
              {f.cancel}
            </Button>
            <Button
              disabled={busy}
              onClick={async () => {
                if (!pending) return;
                setBusy(true);
                try {
                  await setBusinessFeature({ data: { tenantId, key: pending.key, enabled: pending.on, reason: reason || undefined } });
                  toast.success(f.saved);
                  setPending(null);
                  await queryClient.invalidateQueries({ queryKey: ["console"] });
                } catch (e) {
                  toast.error((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {pending ? f.confirm(pending.on) : ""}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function FirstOwner({ tenantId }: { tenantId: string }) {
  const client = useQueryClient();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Card className="space-y-3 p-4" data-testid="first-owner">
      <h3 className="font-semibold">This business has no team</h3>
      <p className="text-sm">Assign the first owner using a verified portal account. This grants access to the business, including its calls, team and billing.</p>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); setConfirm(true); }}>
        <label className="space-y-1 text-sm">Owner email
          <Input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <Button type="submit">Review assignment</Button>
      </form>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogTitle>Assign first business owner?</DialogTitle>
          <DialogDescription>Give {email} full owner access to {tenantId}? This will be recorded in the audit log.</DialogDescription>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setConfirm(false)}>Cancel</Button>
            <Button disabled={busy} onClick={async () => {
              setBusy(true);
              try {
                const result = await recoverBusinessOwner({ data: { tenantId, email } });
                if (!result.ok) return toast.error(result.reason);
                setConfirm(false);
                toast.success("Business owner assigned.");
                await client.invalidateQueries({ queryKey: ["console"] });
                await router.invalidate();
              } catch {
                toast.error("Could not assign the owner. Refresh the team and try again.");
              } finally {
                setBusy(false);
              }
            }}>Assign owner</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function Users({ tenantId, canCreate }: { tenantId: string; canCreate: boolean }) {
  const u = m.users;
  const query = useQuery({ queryKey: ["console", "members", tenantId], queryFn: () => getConsoleMembers({ data: { tenantId } }) });
  return (
    <div className="max-w-3xl space-y-3">
      <p className="text-sm text-muted-foreground">{u.intro}</p>
      {canCreate && query.data?.length === 0 && <FirstOwner key={tenantId} tenantId={tenantId} />}
      <Table>
        <THead>
          <Tr>
            <Th>{u.columns.email}</Th>
            <Th>{u.columns.role}</Th>
            <Th>{u.columns.added}</Th>
            <Th>{u.columns.signedIn}</Th>
          </Tr>
        </THead>
        <TBody>
          {query.data?.map((p) => (
            <Tr key={p.memberId}>
              <Td className="font-medium">{p.email}</Td>
              <Td>{ROLE_LABELS[p.role as keyof typeof ROLE_LABELS] ?? p.role}</Td>
              <Td className="text-muted-foreground">{when(p.joinedAt)}</Td>
              <Td>{p.active ? u.yes : <span className="text-muted-foreground">{u.notYet}</span>}</Td>
            </Tr>
          ))}
        </TBody>
      </Table>
    </div>
  );
}

function Usage({ tenantId }: { tenantId: string }) {
  const u = m.usage;
  const query = useQuery({ queryKey: ["console", "usage", tenantId], queryFn: () => getConsoleUsage({ data: { tenantId } }) });
  const days = query.data?.days ?? [];
  const max = Math.max(0.000001, ...days.map((d) => Number(d.cost)));
  return (
    <div className="max-w-4xl space-y-4" data-testid="business-usage">
      <p className="text-sm text-muted-foreground">{u.intro}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {query.data?.months.map((mo) => (
          <Stat key={mo.month} label={u.month(mo.month)}>
            {formatUsd(mo.cost)} <span className="text-sm font-normal text-muted-foreground">· {u.calls(mo.calls)}</span>
          </Stat>
        ))}
      </div>
      <Card className="p-4">
        <div className="mb-2 text-xs text-muted-foreground">{u.last30}</div>
        <div className="flex h-28 items-end gap-1" role="img" aria-label={`${u.last30}: ${u.columns.cost}`}>
          {days.map((d) => (
            <div key={d.day} className="flex-1 rounded-t-sm bg-primary/70" style={{ height: `${Math.max(2, (Number(d.cost) / max) * 100)}%` }} title={`${d.day}: ${formatUsd(d.cost)}, ${d.calls} calls`} />
          ))}
        </div>
      </Card>
      <Table>
        <THead>
          <Tr>
            <Th>{u.columns.day}</Th>
            <Th className="text-right">{u.columns.calls}</Th>
            <Th className="text-right">{u.columns.minutes}</Th>
            <Th className="text-right">{u.columns.cost}</Th>
          </Tr>
        </THead>
        <TBody>
          {[...days].reverse().filter((d) => d.calls > 0).map((d) => (
            <Tr key={d.day}>
              <Td>{d.day}</Td>
              <Td className="text-right tabular-nums">{d.calls}</Td>
              <Td className="text-right tabular-nums">{d.minutes}</Td>
              <Td className="text-right tabular-nums">{formatUsd(d.cost)}</Td>
            </Tr>
          ))}
        </TBody>
      </Table>
    </div>
  );
}

function Audit({ tenantId }: { tenantId: string }) {
  const a = m.audit;
  const query = useQuery({ queryKey: ["console", "audit", tenantId], queryFn: () => getConsoleAudit({ data: { tenantId } }) });
  return (
    <div className="max-w-4xl space-y-3" data-testid="business-audit">
      <p className="text-sm text-muted-foreground">{a.intro}</p>
      {query.data?.length === 0 && <p className="text-sm text-muted-foreground">{a.none}</p>}
      <Table>
        <THead>
          <Tr>
            <Th>{a.columns.when}</Th>
            <Th>{a.columns.who}</Th>
            <Th>{a.columns.action}</Th>
          </Tr>
        </THead>
        <TBody>
          {query.data?.map((r) => (
            <Tr key={r.id}>
              <Td className="whitespace-nowrap text-muted-foreground">{when(r.at)}</Td>
              <Td>{r.who}</Td>
              <Td>
                <code className="text-xs">{r.action}</code>
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
    </div>
  );
}

function Danger({ b, onDone }: { b: Business; onDone: () => Promise<void> }) {
  const d = m.danger;
  const suspended = Boolean(b.suspendedAt);
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="max-w-2xl rounded-lg border border-live/40 bg-surface" data-testid="danger-zone">
      <div className="space-y-1 p-5">
        <h2 className="text-base font-semibold">{suspended ? d.unsuspendTitle : d.suspendTitle}</h2>
        <p className="text-sm text-muted-foreground">{suspended ? d.unsuspendHelp : d.suspendHelp}</p>
      </div>
      <form
        className="space-y-4 border-t border-border p-5"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await setBusinessSuspended({ data: { tenantId: b.id, suspend: !suspended, confirmName: typed, reason: reason || undefined } });
            toast.success(d.done);
            setTyped("");
            setReason("");
            await onDone();
          } catch (err) {
            toast.error((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {!suspended && (
          <div className="space-y-1.5">
            <Label htmlFor="suspend-reason">{d.reason}</Label>
            <Input id="suspend-reason" className="w-full" value={reason} onChange={(e) => setReason(e.target.value)} required />
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="suspend-confirm">{d.typeName(b.name)}</Label>
          <Input id="suspend-confirm" className="w-full" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </div>
        <Button type="submit" variant={suspended ? "default" : "destructive"} disabled={busy || typed.trim() !== b.name || (!suspended && !reason.trim())}>
          {suspended ? d.unsuspend : d.suspend}
        </Button>
      </form>
    </div>
  );
}

/** The business's plan (B1): what it pays and includes; staff can move it to a plan at no charge. */
function PlanCard({ tenantId }: { tenantId: string }) {
  const p = pm.business;
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["console", "business-plan", tenantId], queryFn: () => getBusinessPlan({ data: { tenantId } }) });
  const plans = useQuery({ queryKey: ["console", "plans"], queryFn: () => getPlans() });
  const [open, setOpen] = useState(false);
  const [planKey, setPlanKey] = useState("");
  const [reason, setReason] = useState("");
  const s = query.data?.subscription;
  return (
    <Card className="flex flex-wrap items-center gap-4 p-4" data-testid="business-plan">
      <div className="min-w-0 flex-1">
        <div className="text-xs text-muted-foreground">{p.title}</div>
        {s ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-lg font-semibold">{s.planName}</span>
            <Badge tone={s.status === "active" || s.status === "comped" ? "ok" : s.status === "trial" || s.status === "onboarding" ? "info" : "live"}>{p.status[s.status] ?? s.status}</Badge>
            <span className="text-sm text-muted-foreground">
              {Number(s.priceMxn) > 0 ? p.price(formatMxn(s.priceMxn)) : p.noCharge} · {p.included(s.includedMinutes)}
            </span>
            {query.data?.usage && (
              <span className="w-full text-sm" data-testid="business-usage-minutes">
                {p.usedThisPeriod(query.data.usage.usedMinutes, query.data.usage.includedMinutes, query.data.usage.extraMinutes)}
              </span>
            )}
          </div>
        ) : (
          <span className="text-sm text-muted-foreground">{p.none}</span>
        )}
      </div>
      {query.data?.canEdit && (
        <Button size="sm" variant="secondary" onClick={() => (setPlanKey(s?.planKey ?? ""), setReason(""), setOpen(true))}>
          {p.change}
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>{p.changeTitle}</DialogTitle>
          <DialogDescription>{p.changeHelp}</DialogDescription>
          <div className="space-y-1.5">
            <Label htmlFor="comp-plan">{p.plan}</Label>
            <Select id="comp-plan" className="w-full" value={planKey} onChange={(e) => setPlanKey(e.target.value)}>
              {plans.data?.plans.map((x) => (
                <option key={x.key} value={x.key}>
                  {x.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="comp-reason">{p.reason}</Label>
            <Input id="comp-reason" className="w-full" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <DialogFooter>
            <Button
              disabled={!planKey || reason.trim().length < 3}
              onClick={async () => {
                try {
                  await compBusinessPlan({ data: { tenantId, planKey, reason } });
                  setOpen(false);
                  await queryClient.invalidateQueries({ queryKey: ["console"] });
                } catch (e) {
                  toast.error((e as Error).message);
                }
              }}
            >
              {p.confirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
