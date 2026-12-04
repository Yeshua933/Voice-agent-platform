// A business's Billing tab in the console (billing plan B6): our minutes against what was reported
// and billed, days held for review, and staff corrections (credit, refund, discount).
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { formatMxn } from "../../lib/money";
import { businessBillingMessages as m } from "../../messages/console";
import { adjustBilling, decideUsageHold, getBusinessBilling } from "../../server/fns";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "../ui/dialog";
import { Input, Select } from "../ui/input";
import { Label } from "../ui/label";
import { TBody, THead, Table, Td, Th, Tr } from "../ui/table";
import { toast } from "../ui/toaster";

const pesos = (centavos: number) => formatMxn(centavos / 100);
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });

export function BusinessBilling({ tenantId }: { tenantId: string }) {
  const queryClient = useQueryClient();
  const key = ["console", "business-billing", tenantId];
  const query = useQuery({ queryKey: key, queryFn: () => getBusinessBilling({ data: { tenantId } }) });
  const [deciding, setDeciding] = useState<{ id: number; day: string; decision: "released" | "waived" } | null>(null);
  const r = query.data;
  if (!r) return <p className="text-muted-foreground">…</p>;
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });
  const rows: Array<[string, string | number, string?]> = [
    [m.rows.used, r.usedMinutes],
    [m.rows.included, r.includedMinutes],
    [m.rows.held, r.heldMinutes, "held"],
    [m.rows.chargeable, r.chargeable, "chargeable"],
    [m.rows.limit, r.extraLimit],
    [m.rows.reported, r.reportedThisPeriod, "reported"],
    [m.rows.difference, Math.max(0, r.chargeable - r.reportedThisPeriod)],
  ];
  return (
    <div className="max-w-4xl space-y-4" data-testid="business-billing">
      <p className="text-sm text-muted-foreground">{m.intro}</p>
      <Card className="p-4">
        <h3 className="mb-2 text-sm font-semibold">{m.period(r.period)}</h3>
        <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          {rows.map(([label, value, id]) => (
            <div key={label} className="flex justify-between gap-4 border-b border-border/60 py-1">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="tabular-nums" data-testid={id ? `recon-${id}` : undefined}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
        {r.creditCentavos > 0 && <p className="mt-2 text-sm text-ok">{m.creditBalance(pesos(r.creditCentavos))}</p>}
      </Card>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold">{m.holdsTitle}</h3>
        <p className="text-sm text-muted-foreground">{m.holdsHelp}</p>
        {r.holds.length === 0 ? (
          <p className="text-sm text-muted-foreground">{m.noHolds}</p>
        ) : (
          <ul className="space-y-2" data-testid="usage-holds">
            {r.holds.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-2 rounded-md border border-border p-3 text-sm" data-day={h.day}>
                <span className="font-medium">{h.day}</span>
                <span className="text-muted-foreground">{m.holdRow(h.minutes, h.usual)}</span>
                <Badge tone={h.status === "held" ? "warn" : h.status === "released" ? "info" : "neutral"}>{m.holdStatus[h.status] ?? h.status}</Badge>
                {h.decidedBy && (
                  <span className="text-xs text-muted-foreground">
                    {h.decidedBy}: {h.reason}
                  </span>
                )}
                {h.status === "held" && r.canManage && (
                  <span className="ml-auto flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setDeciding({ id: h.id, day: h.day, decision: "waived" })}>
                      {m.waive}
                    </Button>
                    <Button size="sm" onClick={() => setDeciding({ id: h.id, day: h.day, decision: "released" })}>
                      {m.release}
                    </Button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold">{m.billedTitle}</h3>
        {r.billed.length === 0 ? (
          <p className="text-sm text-muted-foreground">{m.noInvoices}</p>
        ) : (
          <Table data-testid="billed">
            <THead>
              <Tr>
                <Th>{m.billedColumns.date}</Th>
                <Th className="text-right">{m.billedColumns.extra}</Th>
                <Th className="text-right">{m.billedColumns.total}</Th>
                <Th className="text-right">{m.billedColumns.refunded}</Th>
              </Tr>
            </THead>
            <TBody>
              {r.billed.map((b) => (
                <Tr key={b.invoiceId}>
                  <Td>{day(b.created)}</Td>
                  <Td className="text-right tabular-nums">{b.extraMinutes}</Td>
                  <Td className="text-right tabular-nums">{pesos(b.totalCentavos)}</Td>
                  <Td className="text-right tabular-nums">{b.refundedCentavos > 0 ? pesos(b.refundedCentavos) : "—"}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
        <h3 className="pt-2 text-sm font-semibold">{m.reportsTitle}</h3>
        {r.reports.length === 0 ? (
          <p className="text-sm text-muted-foreground">{m.noReports}</p>
        ) : (
          <ul className="text-sm tabular-nums">
            {r.reports.map((x) => (
              <li key={x.period}>
                {x.period}: {x.minutes}
              </li>
            ))}
          </ul>
        )}
      </section>

      {r.canManage && <Adjust tenantId={tenantId} invoices={r.billed} onDone={refresh} />}

      <section className="space-y-2">
        <h3 className="text-sm font-semibold">{m.historyTitle}</h3>
        {r.adjustments.length === 0 ? (
          <p className="text-sm text-muted-foreground">{m.noHistory}</p>
        ) : (
          <ul className="space-y-1 text-sm" data-testid="adjustments">
            {r.adjustments.map((a) => (
              <li key={a.id}>
                {m.history(m.kinds[a.kind] ?? a.kind, a.kind === "discount" ? `${a.percentOff}%` : formatMxn(a.amountMxn), a.createdBy, day(a.createdAt))}
                <span className="text-muted-foreground"> — {a.reason}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {deciding && (
        <DecideDialog
          deciding={deciding}
          onClose={() => setDeciding(null)}
          onDone={async () => {
            setDeciding(null);
            await refresh();
          }}
        />
      )}
    </div>
  );
}

function DecideDialog({ deciding, onClose, onDone }: { deciding: { id: number; day: string; decision: "released" | "waived" }; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle>{m.decideTitle(deciding.decision, deciding.day)}</DialogTitle>
        <DialogDescription>{m.decideHelp(deciding.decision)}</DialogDescription>
        <div className="space-y-1.5">
          <Label htmlFor="hold-reason">{m.reason}</Label>
          <Input id="hold-reason" className="w-full" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <DialogFooter>
          <Button
            disabled={busy || reason.trim().length < 3}
            onClick={async () => {
              setBusy(true);
              try {
                await decideUsageHold({ data: { holdId: deciding.id, decision: deciding.decision, reason } });
                onDone();
              } catch (error) {
                toast.error((error as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {deciding.decision === "released" ? m.release : m.waive}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Adjust({ tenantId, invoices, onDone }: { tenantId: string; invoices: Array<{ invoiceId: string; created: string; totalCentavos: number }>; onDone: () => void }) {
  const [kind, setKind] = useState<"credit" | "refund" | "discount">("credit");
  const [amount, setAmount] = useState("");
  const [percent, setPercent] = useState("10");
  const [invoiceId, setInvoiceId] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = reason.trim().length >= 3 && (kind === "discount" ? Number(percent) >= 1 && Number(percent) <= 100 : /^\d+(\.\d{1,2})?$/.test(amount) && Number(amount) > 0 && (kind !== "refund" || invoiceId));
  return (
    <Card className="space-y-3 p-4" data-testid="billing-adjust">
      <div>
        <h3 className="text-sm font-semibold">{m.adjustTitle}</h3>
        <p className="text-sm text-muted-foreground">{m.adjustHelp}</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="adj-kind" className="block">{m.type}</Label>
          <Select id="adj-kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            {(["credit", "refund", "discount"] as const).map((k) => (
              <option key={k} value={k}>
                {m.kinds[k]}
              </option>
            ))}
          </Select>
        </div>
        {kind === "discount" ? (
          <div className="space-y-1.5">
            <Label htmlFor="adj-percent" className="block">{m.percent}</Label>
            <Input id="adj-percent" type="number" min={1} max={100} className="w-28" value={percent} onChange={(e) => setPercent(e.target.value)} />
          </div>
        ) : (
          <div className="space-y-1.5">
            <Label htmlFor="adj-amount" className="block">{m.amount}</Label>
            <Input id="adj-amount" inputMode="decimal" className="w-32" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
        )}
        {kind === "refund" && (
          <div className="space-y-1.5">
            <Label htmlFor="adj-invoice" className="block">{m.invoice}</Label>
            <Select id="adj-invoice" value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)}>
              <option value="">—</option>
              {invoices.map((i) => (
                <option key={i.invoiceId} value={i.invoiceId}>
                  {day(i.created)} · {pesos(i.totalCentavos)}
                </option>
              ))}
            </Select>
          </div>
        )}
        <div className="min-w-56 flex-1 space-y-1.5">
          <Label htmlFor="adj-reason" className="block">{m.reason}</Label>
          <Input id="adj-reason" className="w-full" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <Button
          disabled={busy || !ready}
          onClick={async () => {
            setBusy(true);
            try {
              await adjustBilling({
                data: { tenantId, kind, reason, ...(kind === "discount" ? { percentOff: Number(percent) } : { amountMxn: amount }), ...(kind === "refund" ? { invoiceId } : {}) },
              });
              toast.success(m.applied);
              setAmount("");
              setReason("");
              onDone();
            } catch (error) {
              toast.error((error as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {m.apply}
        </Button>
      </div>
    </Card>
  );
}
