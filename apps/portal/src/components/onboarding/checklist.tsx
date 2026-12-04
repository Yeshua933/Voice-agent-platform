// Getting started (billing plan B10): the business's onboarding steps on its Calls page, until it
// goes live. Steps tick themselves from the business's data; links go where each step is done.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, Circle } from "lucide-react";
import { fmt } from "../../lib/i18n";
import { cn } from "../../lib/utils";
import { onboardingMessages as m } from "../../messages/onboarding";
import { getOnboarding, setOnboardingAlone } from "../../server/fns";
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

export function GettingStarted({ tenantId }: { tenantId: string | undefined }) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["onboarding", tenantId], queryFn: () => getOnboarding(), refetchInterval: 30_000 });
  const d = query.data;
  if (!d) return null;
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
            {s.key === "team" && !s.done && d.can.team && (
              <label className="flex w-full items-center gap-2 pl-6 text-xs text-muted-foreground">
                <Switch
                  checked={d.workingAlone}
                  onCheckedChange={async (alone) => {
                    await setOnboardingAlone({ data: { alone } });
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
    </Card>
  );
}
