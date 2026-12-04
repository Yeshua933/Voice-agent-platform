import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import { useEffect, useState } from "react";
import { z } from "zod";
import { SettingsSection } from "../../components/patterns/settings";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { toast } from "../../components/ui/toaster";
import { formatMxn } from "../../lib/money";
import { cn } from "../../lib/utils";
import { billingMessages as m } from "../../messages/billing";
import { cancelPlan, confirmPlan, getBilling, openBillingPortal, quotePlan, saveExtraLimit } from "../../server/fns";
import { currentLocale, fmt } from "../../lib/i18n";

/** Settings → Billing (billing plan B5): plan, next bill so far, extra-minutes limit, plan changes and invoices. */
export const Route = createFileRoute("/_app/settings/billing")({
  validateSearch: z.object({ checkout: z.enum(["done", "canceled"]).optional() }),
  component: BillingPage,
});

type Data = NonNullable<Awaited<ReturnType<typeof getBilling>>>;
type Quote = Awaited<ReturnType<typeof quotePlan>>;

const pesos = (centavos: number) => formatMxn(centavos / 100);
const date = (iso: string | null | undefined) => (iso ? fmt.date(iso) : "—");
const STATUS_TONE: Record<string, "ok" | "warn" | "live" | "neutral" | "info"> = { active: "ok", trial: "info", past_due: "live", suspended: "live", canceled: "neutral", comped: "neutral", onboarding: "neutral" };

function BillingPage() {
  const { shell } = Route.useRouteContext();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const key = ["billing", shell.active?.tenantId];
  const query = useQuery({ queryKey: key, queryFn: () => getBilling() });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["billing"] });

  useEffect(() => {
    if (!search.checkout) return;
    if (search.checkout === "done") toast.success(m.checkoutDone);
    else toast(m.checkoutCanceled);
    void navigate({ to: "/settings/billing", search: {}, replace: true });
    // The webhook may land a moment after the redirect; look again shortly.
    const t = setTimeout(refresh, 2000);
    return () => clearTimeout(t);
  }, [search.checkout]);

  const data = query.data;
  if (query.isLoading) return <p className="text-muted-foreground">…</p>;
  if (!data) return <p className="text-muted-foreground">{m.nextBill.none}</p>;
  return (
    <div className="space-y-6" data-testid="billing">
      <PlanSummary data={data} />
      {data.status !== "comped" && <ExtraLimit data={data} onSaved={refresh} />}
      <PlanPicker data={data} onChanged={refresh} />
      <Payment data={data} />
      {data.canChange && ["trial", "active", "past_due"].includes(data.status) && <CancelPlan data={data} onChanged={refresh} />}
    </div>
  );
}

function PlanSummary({ data }: { data: Data }) {
  const bill = data.nextBill;
  return (
    <SettingsSection title={m.title} description={m.description} testId="billing-summary">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-lg font-semibold">{data.plan.name}</span>
            <Badge tone={STATUS_TONE[data.status] ?? "neutral"}>{m.status[data.status] ?? data.status}</Badge>
          </div>
          <p className="text-sm tabular-nums">
            {pesos(data.plan.priceCentavos)}
            <span className="text-muted-foreground">{m.plans.perMonth}</span>
          </p>
          {data.status === "past_due" && (
            <p className="flex gap-2 text-sm text-live" role="alert">
              <AlertTriangle className="size-4 shrink-0" aria-hidden />
              {m.pastDue}
            </p>
          )}
          {data.status === "trial" && <p className="text-sm text-muted-foreground">{m.trialEnds(date(data.trialEndsAt))}</p>}
          {data.status === "trial" && !data.trialConfirmed && <p className="text-sm text-warn" data-testid="trial-unconfirmed">{m.plans.unconfirmed}</p>}
          {data.graceEndsAt && <p className="text-sm text-live">{m.graceEnds(date(data.graceEndsAt))}</p>}
          {data.priceChange && <p className="text-sm text-warn" data-testid="price-change">{m.priceChange(pesos(data.priceChange.amountCentavos), date(data.priceChange.at))}</p>}
          {data.status === "active" && !data.cancelAtPeriodEnd && <p className="text-sm text-muted-foreground">{m.renews(date(data.periodEnd))}</p>}
          {data.cancelAtPeriodEnd && <p className="text-sm text-warn">{m.endsOn(date(data.periodEnd))}</p>}
          {data.heldDays.length > 0 && <p className="text-sm text-warn" data-testid="held-days">{m.held(data.heldDays)}</p>}
          {data.scheduled && <p className="text-sm text-warn" data-testid="scheduled-change">{m.scheduled(data.scheduled.name, date(data.scheduled.at))}</p>}
          {data.usage && (
            <p className="text-sm text-muted-foreground">
              {m.minutes(data.usage.used, data.usage.included)}
              {data.usage.extra > 0 && ` · ${m.extraUsed(data.usage.extra)}`}
            </p>
          )}
        </div>
        <Card className="space-y-2 p-4" data-testid="next-bill">
          <h3 className="text-sm font-semibold">{m.nextBill.title}</h3>
          {bill ? (
            <>
              <p className="text-xs text-muted-foreground">{m.nextBill.on(date(bill.at))}</p>
              <dl className="space-y-1 text-sm tabular-nums">
                <div className="flex justify-between gap-4">
                  <dt>{m.nextBill.plan}</dt>
                  <dd>{pesos(bill.planCentavos)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt>{m.nextBill.extra(data.usage?.chargeableExtra ?? 0)}</dt>
                  <dd>{pesos(bill.extraCentavos)}</dd>
                </div>
                {data.creditCentavos > 0 && (
                  <div className="flex justify-between gap-4 text-ok">
                    <dt>{m.nextBill.credit}</dt>
                    <dd data-testid="next-bill-credit">−{pesos(Math.min(data.creditCentavos, bill.planCentavos + bill.extraCentavos))}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-4 border-t border-border pt-1 font-semibold">
                  <dt>{m.nextBill.total}</dt>
                  <dd data-testid="next-bill-total">{pesos(Math.max(0, bill.planCentavos + bill.extraCentavos - data.creditCentavos))}</dd>
                </div>
              </dl>
              <p className="text-xs text-muted-foreground">{m.nextBill.note}</p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{m.nextBill.none}</p>
          )}
        </Card>
      </div>
    </SettingsSection>
  );
}

function ExtraLimit({ data, onSaved }: { data: Data; onSaved: () => void }) {
  const [value, setValue] = useState(String(data.extraLimit.value));
  const [busy, setBusy] = useState(false);
  useEffect(() => setValue(String(data.extraLimit.value)), [data.extraLimit.value]);
  const n = Number(value);
  const valid = Number.isInteger(n) && n >= 0 && n <= data.extraLimit.max;
  const trial = data.status === "trial";
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await saveExtraLimit({ data: { limit: n } });
          toast.success(m.limit.saved);
          onSaved();
        } catch (error) {
          toast.error((error as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <SettingsSection
        title={m.limit.title}
        description={m.limit.description(data.extraLimit.max)}
        testId="extra-limit"
        footer={
          data.canChange &&
          !trial && (
            <Button type="submit" disabled={busy || !valid || n === data.extraLimit.value}>
              {m.limit.save}
            </Button>
          )
        }
      >
        {trial ? (
          <p className="text-sm text-muted-foreground">{m.limit.trial}</p>
        ) : (
          <div className="flex flex-wrap items-end gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="extra-limit" className="block">{m.limit.label}</Label>
              <Input id="extra-limit" type="number" min={0} max={data.extraLimit.max} step={1} className="w-32" value={value} disabled={!data.canChange} onChange={(e) => setValue(e.target.value)} />
            </div>
            <p className="pb-2 text-sm text-muted-foreground" data-testid="extra-worst">
              {valid && n === 0 ? m.limit.zero : valid ? m.limit.worst(pesos(n * data.plan.overageCentavos)) : ""}
            </p>
          </div>
        )}
      </SettingsSection>
    </form>
  );
}

function PlanPicker({ data, onChanged }: { data: Data; onChanged: () => void }) {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const ask = async (planKey: string) => {
    setBusy(planKey);
    try {
      setQuote(await quotePlan({ data: { planKey } }));
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <SettingsSection title={m.plans.title} description={m.plans.description} testId="plan-picker">
      <div className="grid gap-3 sm:grid-cols-2">
        {data.plans.map((p) => {
          // A plan not started yet (B13 self-serve, staff "owner starts it") is not current: it can be chosen.
          const current = p.key === data.plan.key && data.status !== "canceled" && data.status !== "onboarding";
          const scheduled = data.scheduled?.key === p.key;
          return (
            <Card key={p.key} className={cn("flex flex-col gap-2 p-4", current && "border-primary")} data-testid="billing-plan" data-key={p.key}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{p.name}</span>
                {current && <Badge tone="info">{m.plans.current}</Badge>}
              </div>
              <p className="text-lg font-semibold tabular-nums">
                {pesos(p.priceCentavos)}
                <span className="text-sm font-normal text-muted-foreground">{m.plans.perMonth}</span>
              </p>
              <ul className="space-y-0.5 text-sm text-muted-foreground">
                <li>{m.plans.minutes(p.includedMinutes)}</li>
                {p.overageCentavos > 0 && <li>{m.plans.extra(pesos(p.overageCentavos))}</li>}
                {p.trialDays > 0 && <li>{m.plans.trial(p.trialDays, p.trialMinutes)}</li>}
              </ul>
              <div className="mt-auto pt-1">
                {p.notForSale ? (
                  <span className="text-sm text-muted-foreground">{m.plans.notForSale}</span>
                ) : current && data.status === "trial" && !data.trialConfirmed ? (
                  data.canChange && (
                    <Button size="sm" disabled={busy !== null} onClick={() => ask(p.key)}>
                      {m.plans.confirm}
                    </Button>
                  )
                ) : current && data.scheduled ? (
                  data.canChange && (
                    <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => ask(p.key)}>
                      {m.plans.keep}
                    </Button>
                  )
                ) : (
                  !current &&
                  !scheduled &&
                  data.canChange && (
                    <Button size="sm" disabled={busy !== null} onClick={() => ask(p.key)}>
                      {m.plans.choose}
                    </Button>
                  )
                )}
              </div>
            </Card>
          );
        })}
      </div>
      {quote && <QuoteDialog quote={quote} onClose={() => setQuote(null)} onDone={onChanged} />}
    </SettingsSection>
  );
}

/** The exact amount today and from next month, then one explicit confirm. */
function QuoteDialog({ quote, onClose, onDone }: { quote: Quote; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const explain = quote.kind === "checkout" && quote.trialDays > 0 ? m.quote.checkoutTrial(quote.trialDays) : m.quote.explain[quote.kind];
  const label = quote.todayCentavos > 0 ? m.quote.confirmPay(pesos(quote.todayCentavos)) : m.quote.confirm;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent data-testid="plan-quote">
        <DialogTitle>{m.quote.title(quote.planName)}</DialogTitle>
        <DialogDescription>{explain}</DialogDescription>
        <dl className="space-y-2 rounded-md border border-border p-3 text-sm tabular-nums">
          <div className="flex justify-between gap-4">
            <dt>{m.quote.today}</dt>
            <dd className="font-semibold" data-testid="quote-today">
              {pesos(quote.todayCentavos)}
            </dd>
          </div>
          {quote.kind !== "keep" && quote.kind !== "same" && (
            <div className="flex justify-between gap-4">
              <dt>{m.quote.monthly(date(quote.monthlyFrom))}</dt>
              <dd data-testid="quote-monthly">
                {pesos(quote.monthlyCentavos)} {m.quote.perMonth}
              </dd>
            </div>
          )}
        </dl>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            {m.quote.cancel}
          </Button>
          <Button
            disabled={busy}
            data-testid="quote-confirm"
            onClick={async () => {
              setBusy(true);
              try {
                const result = await confirmPlan({
                  data: { planKey: quote.planKey, expectedTodayCentavos: quote.todayCentavos, expectedMonthlyCentavos: quote.monthlyCentavos, prorationDate: quote.prorationDate },
                });
                if (result.redirectUrl) {
                  toast(m.quote.done.checkout);
                  window.location.assign(result.redirectUrl);
                  return;
                }
                toast.success(m.quote.done[result.kind] ?? m.quote.done.same);
                onClose();
                onDone();
                // The provider's webhook updates the plan a moment later.
                setTimeout(onDone, 1500);
              } catch (error) {
                toast.error((error as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {label}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Payment({ data }: { data: Data }) {
  const [busy, setBusy] = useState(false);
  return (
    <SettingsSection
      title={m.payment.title}
      description={data.hasBillingAccount ? m.payment.description : m.payment.noAccount}
      testId="billing-payment"
      footer={
        data.canChange &&
        data.hasBillingAccount && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                window.location.assign((await openBillingPortal()).url);
              } catch (error) {
                toast.error((error as Error).message);
                setBusy(false);
              }
            }}
          >
            {m.payment.manage}
          </Button>
        )
      }
    >
      {data.invoices.length === 0 ? (
        <p className="text-sm text-muted-foreground">{m.payment.none}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-testid="invoices">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-1.5 pr-3 font-medium">{m.payment.columns.date}</th>
                <th className="py-1.5 pr-3 font-medium">{m.payment.columns.description}</th>
                <th className="py-1.5 pr-3 text-right font-medium">{m.payment.columns.amount}</th>
                <th className="py-1.5 pr-3 font-medium">{m.payment.columns.status}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.invoices.map((i) => (
                <tr key={i.id} className="border-t border-border">
                  <td className="py-1.5 pr-3 whitespace-nowrap">{date(i.created)}</td>
                  <td className="py-1.5 pr-3">{i.description}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{pesos(i.totalCentavos)}</td>
                  <td className="py-1.5 pr-3">{m.payment.status[i.status] ?? i.status}</td>
                  <td className="py-1.5 text-right">
                    {i.url && (
                      <a href={i.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                        {m.payment.view}
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SettingsSection>
  );
}

function CancelPlan({ data, onChanged }: { data: Data; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async (cancel: boolean) => {
    setBusy(true);
    try {
      await cancelPlan({ data: { cancel } });
      toast.success(cancel ? m.cancel.canceled : m.cancel.resumed);
      setOpen(false);
      onChanged();
      setTimeout(onChanged, 1500);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const end = date(data.periodEnd);
  return (
    <SettingsSection
      title={m.cancel.title}
      description={m.cancel.description(end)}
      testId="billing-cancel"
      footer={
        data.cancelAtPeriodEnd ? (
          <Button disabled={busy} onClick={() => run(false)}>
            {m.cancel.resume}
          </Button>
        ) : (
          <Button variant="secondary" disabled={busy} onClick={() => setOpen(true)}>
            {m.cancel.button}
          </Button>
        )
      }
    >
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>{m.cancel.confirmTitle}</DialogTitle>
          <DialogDescription>{m.cancel.confirmBody(end)}</DialogDescription>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              {m.cancel.keep}
            </Button>
            <Button disabled={busy} onClick={() => run(true)}>
              {m.cancel.confirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SettingsSection>
  );
}
