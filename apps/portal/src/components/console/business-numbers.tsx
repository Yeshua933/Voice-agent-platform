// A business's phone numbers in the console (billing plan B12). Gate G5 default: staff assign a
// number by hand (bought in Twilio by the owner); nothing here buys a number.
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { assignBusinessNumber, setBusinessNumberActive } from "../../server/fns";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { Input } from "../ui/input";
import { toast } from "../ui/toaster";

export function BusinessNumbers({ tenantId, numbers, canManage }: { tenantId: string; numbers: Array<{ e164: string; label: string | null; active: boolean }>; canManage: boolean }) {
  const queryClient = useQueryClient();
  const [e164, setE164] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await queryClient.invalidateQueries({ queryKey: ["console"] });
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="space-y-3 p-4" data-testid="business-numbers">
      <div>
        <div className="text-xs text-muted-foreground">Phone numbers</div>
        <p className="text-sm text-muted-foreground">Calls to an active number reach this business's agent. Numbers are bought in Twilio by hand for now (gate G5), then assigned here.</p>
      </div>
      <ul className="space-y-1">
        {numbers.map((n) => (
          <li key={n.e164} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium tabular-nums">{n.e164}</span>
            <Badge tone={n.active ? "ok" : "neutral"}>{n.active ? "Active" : "Off"}</Badge>
            <span className="text-muted-foreground">{n.label}</span>
            {canManage && (
              <Button size="sm" variant="ghost" className="ml-auto" disabled={busy} onClick={() => run(() => setBusinessNumberActive({ data: { tenantId, e164: n.e164, active: !n.active } }))}>
                {n.active ? "Turn off" : "Turn on"}
              </Button>
            )}
          </li>
        ))}
        {numbers.length === 0 && <li className="text-sm text-muted-foreground">No numbers yet.</li>}
      </ul>
      {canManage && (
        <div className="flex flex-wrap gap-2">
          <Input aria-label="Number to assign" placeholder="+529981234567" className="w-52" value={e164} onChange={(e) => setE164(e.target.value.trim())} />
          <Button size="sm" variant="secondary" disabled={busy || !/^\+[1-9]\d{7,14}$/.test(e164)} onClick={() => run(() => assignBusinessNumber({ data: { tenantId, e164 } }).then(() => setE164("")))}>
            Assign number
          </Button>
        </div>
      )}
    </Card>
  );
}
