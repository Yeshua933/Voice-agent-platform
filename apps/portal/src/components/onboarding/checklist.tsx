// Getting started (billing plan B10): the business's onboarding steps on its Calls page, until it
// goes live. Steps tick themselves from the business's data; links go where each step is done.
import { useState } from "react";
import { Input } from "../ui/input";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, Circle } from "lucide-react";
import { fmt } from "../../lib/i18n";
import { cn } from "../../lib/utils";
import { onboardingMessages as m } from "../../messages/onboarding";
import { enableTestCaller, getOnboarding, goLiveBusiness, setOnboardingAlone } from "../../server/fns";
import { Button } from "../ui/button";
import { toast } from "../ui/toaster";
import { Card } from "../ui/card";
import { Switch } from "../ui/switch";

type Data = NonNullable<Awaited<ReturnType<typeof getOnboarding>>>;

function action(key: string, can: Data["can"]) {
  const link = (to: string, label: string) => (
    <Link to={to} className="text-sm font-medium text-primary hover:underline">
      {label}
    </Link>
  );
  // B11: the wizard is the guided way to these steps; the Knowledge page stays for later edits.
  if ((key === "knowledge" || key === "greeting_privacy") && can.knowledge) return link("/setup", m.actions.setup);
  if (key === "plan" && can.billing) return link("/settings/billing", m.actions.billing);
  if (key === "team" && can.team) return link("/settings/team", m.actions.team);
  if (key === "phone_number" && can.numbers) return link("/settings/numbers", m.actions.numbers);
  return null;
}

function TestCaller({ tenantId }: { tenantId: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  return (
    <form className="w-full space-y-2 pl-6" onSubmit={async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const caller = String(new FormData(form).get("caller")).replace(/[ ()-]/g, "");
      setBusy(true);
      setMessage("");
      try {
        const result = await enableTestCaller({ data: { caller, tenantId } });
        setMessage(result.ok ? m.testReady : m.testError);
        if (result.ok) form.reset();
      } catch {
        setMessage(m.testError);
      } finally {
        setBusy(false);
      }
    }}>
      <label className="block text-sm" htmlFor="test-caller">{m.testLabel}</label>
      <div className="flex flex-wrap items-center gap-2">
        <Input className="max-w-56" type="tel" id="test-caller" name="caller" required placeholder="+529981234567" autoComplete="off" />
        <Button size="sm" variant="secondary" type="submit" disabled={busy}>{m.testButton}</Button>
      </div>
      {message && <p role="status" className="text-sm">{message}</p>}
    </form>
  );
}

export function GettingStarted({ tenantId }: { tenantId: string | undefined }) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["onboarding", tenantId], queryFn: () => getOnboarding(), refetchInterval: 30_000 });
  const d = query.data;
  if (!d || d.tenantId !== tenantId) return null;
  const pct = Math.round((d.done / d.total) * 100);
  return (
    <Card className="space-y-3 p-4" data-testid="getting-started">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 className="text-base font-semibold">{m.title}</h2>
        <span className="text-sm text-muted-foreground" data-testid="onboarding-progress">
          {m.progress(d.done, d.total)}
        </span>
      </div>
      <p className="text-sm text-muted-foreground">{m.intro}</p>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
      <ul className="space-y-2">
        {d.steps.map((s) => (
          <li key={s.key} className="flex flex-wrap items-center gap-2 text-sm" data-step={s.key} data-done={s.done}>
            {s.done ? <CheckCircle2 className="size-4 shrink-0 text-ok" aria-hidden /> : <Circle className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
            <span className={cn("min-w-0 flex-1", s.done && "text-muted-foreground line-through")}>{m.steps[s.key] ?? s.key}</span>
            {s.done && s.at ? <span className="text-xs text-muted-foreground">{m.doneBy(fmt.date(s.at))}</span> : action(s.key, d.can)}
            {s.key === "test_call" && d.canTest && <TestCaller key={tenantId} tenantId={d.tenantId} />}
            {s.key === "team" && !s.done && d.can.team && (
              <label className="flex w-full items-center gap-2 pl-6 text-xs text-muted-foreground">
                <Switch
                  checked={d.workingAlone}
                  onCheckedChange={async (alone) => {
                    await setOnboardingAlone({ data: { alone, tenantId: d.tenantId } });
                    await queryClient.invalidateQueries({ queryKey: ["onboarding"] });
                  }}
                  aria-label={m.alone}
                />
                {m.alone}
              </label>
            )}
          </li>
        ))}
      </ul>
      {/* B12: the go-live checklist. Going live is refused on the server too while a check is missing. */}
      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-3" data-testid="go-live">
        {d.canGoLive ? (
          <Button
            disabled={d.missing.length > 0}
            onClick={async () => {
              const result = await goLiveBusiness({ data: { tenantId: d.tenantId } });
              if (result.ok) {
                toast.success(m.live);
                await queryClient.invalidateQueries();
              } else toast.error(m.missing(result.missing.map((k) => m.steps[k] ?? k).join("; ")));
            }}
          >
            {m.goLive}
          </Button>
        ) : (
          <span className="text-sm text-muted-foreground">{m.ownerGoesLive}</span>
        )}
        <span className="text-xs text-muted-foreground">{d.missing.length ? m.missing(d.missing.map((k) => m.steps[k] ?? k).join("; ")) : m.goLiveHelp}</span>
      </div>
    </Card>
  );
}
