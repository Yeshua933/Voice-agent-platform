import { useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { greetingText } from "@vap/context";
import { Check, Circle } from "lucide-react";
import { Section, lines, toProfile, topicName, useKnowledge } from "../../components/knowledge/editor";
import { Badge } from "../../components/ui/badge";
import { Switch } from "../../components/ui/switch";
import { toast } from "../../components/ui/toaster";
import { setLearning } from "../../server/fns";
import { fmt } from "../../lib/i18n";
import { cn } from "../../lib/utils";
import { contextMessages as m } from "../../messages/context";

export const Route = createFileRoute("/_app/context/")({ component: Overview });

const PLACEHOLDER = /^pendiente/i;

/** Where the business stands and what to do next, as a checklist and short cards. */
function Overview() {
  const { form, live, draft, data, businessId } = useKnowledge();
  const openQuestions = data.gaps.length;
  return (
    <form.Subscribe selector={(s) => s.values}>
      {(v) => {
        const checks: Array<{ key: keyof typeof m.overview.checks; done: boolean; to: string }> = [
          { key: "hours", done: Boolean(v.publishedHours.trim()) && !PLACEHOLDER.test(v.publishedHours.trim()), to: "/context/business" },
          { key: "services", done: lines(v.services).some((s) => !PLACEHOLDER.test(s)), to: "/context/business" },
          { key: "answers", done: v.faqs.filter((f) => f.question.trim() && f.answer.trim()).length >= 3, to: "/context/answers" },
          { key: "privacy", done: Boolean(v.greetingDisclosure.trim()), to: "/context/agent" },
          { key: "language", done: Boolean(v.language && v.style), to: "/context/agent" },
          ...(data.gapsOn ? [{ key: "questions" as const, done: openQuestions === 0, to: "/context/questions" }] : []),
        ];
        const done = checks.filter((c) => c.done).length;
        return (
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]" data-testid="knowledge-overview">
            <div className="space-y-4">
            <Section
              title={m.overview.readiness}
              help={m.overview.readinessHelp}
              action={<Badge tone={done === checks.length ? "ok" : "info"}>{m.overview.ready(done, checks.length)}</Badge>}
            >
              <ul className="divide-y divide-border rounded-md border border-border">
                {checks.map((c) => (
                  <li key={c.key} className="flex items-center gap-3 px-3 py-2.5 text-sm" data-testid={`check-${c.key}`} data-done={c.done}>
                    {c.done ? <Check className="size-4 shrink-0 text-ok" aria-hidden /> : <Circle className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
                    <span className={cn("flex-1", c.done && "text-muted-foreground")}>{m.overview.checks[c.key]}</span>
                    {!c.done && (
                      <Link to={c.to} className="text-sm font-medium text-primary hover:underline">
                        {m.overview.fix}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </Section>
            <Learning />
            </div>
            <div className="space-y-4">
              {data.gapsOn && <WeekStats />}
              <Section title={m.overview.status}>
                <p className="text-sm">{live?.publishedAt ? m.overview.liveSince(live.version, fmt.dateTime(live.publishedAt, { dateStyle: "medium" })) : m.overview.noLive}</p>
                {draft && (
                  <p className="text-sm text-warn">
                    {m.overview.draftPending(draft.version)}{" "}
                    <Link to="/context/publish" className="font-medium text-primary hover:underline">
                      {m.overview.review}
                    </Link>
                  </p>
                )}
              </Section>
              <Section title={m.overview.callerHears}>
                <p className="rounded-md bg-muted p-3 text-sm" data-testid="overview-greeting">
                  “{greetingText(toProfile(v, businessId))}”
                </p>
              </Section>
              {data.gapsOn && (
                <Section
                  title={m.overview.openQuestions}
                  action={
                    openQuestions > 0 && (
                      <Link to="/context/questions" className="text-sm font-medium text-primary hover:underline">
                        {m.overview.seeAll}
                      </Link>
                    )
                  }
                >
                  {data.gaps.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{m.overview.noOpenQuestions}</p>
                  ) : (
                    <ul className="space-y-2 text-sm">
                      {data.gaps.slice(0, 3).map((g) => (
                        <li key={g.topicId} className="flex items-start justify-between gap-2">
                          <span className="min-w-0">
                            <span className="block font-medium">{topicName(g)}</span>
                            <span className="block text-xs text-muted-foreground">“{g.question}”</span>
                          </span>
                          <Badge>{m.gaps.times(g.ids.length)}</Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </Section>
              )}
            </div>
          </div>
        );
      }}
    </form.Subscribe>
  );
}

/** The business's learning switches (K4): each applies at once, outside the draft. */
function Learning() {
  const { data } = useKnowledge();
  const queryClient = useQueryClient();
  const l = m.learning;
  return (
    <Section title={l.title} help={data.canChangeLearning ? l.help : `${l.help} ${l.ownerOnly}`} testId="learning">
      <ul className="divide-y divide-border rounded-md border border-border">
        {data.learning.map((s) => (
          <li key={s.key} className="flex items-start gap-3 px-3 py-3" data-testid={`learning-${s.key}`}>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">{l.items[s.key]!.name}</div>
              <div className="text-xs text-muted-foreground">{s.killed ? l.killed : l.items[s.key]!.description}</div>
            </div>
            <Switch
              aria-label={l.items[s.key]!.name}
              checked={s.on && !s.killed}
              disabled={!data.canChangeLearning || s.killed}
              onCheckedChange={async (on) => {
                try {
                  await setLearning({ data: { key: s.key, enabled: on } });
                  await queryClient.invalidateQueries({ queryKey: ["context"] });
                } catch (e) {
                  toast.error((e as Error).message);
                }
              }}
            />
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** What changed in the last 7 days: new topics, answered and confirmed. */
function WeekStats() {
  const { data } = useKnowledge();
  const since = Date.now() - 7 * 24 * 3600 * 1000;
  const recent = (iso: string | null) => Boolean(iso && new Date(iso).getTime() > since);
  const stats = [
    { label: m.learning.newTopics(data.topics.filter((t) => recent(t.firstSeenAt)).length), tone: "info" as const },
    { label: m.learning.answered(data.topics.filter((t) => t.status === "answered" && recent(t.answeredAt)).length), tone: "ok" as const },
    { label: m.learning.confirmed(data.topics.filter((t) => t.status === "confirmed").length), tone: "ok" as const },
  ];
  return (
    <Section title={m.learning.week} testId="week-stats">
      <div className="flex flex-wrap gap-2">
        {stats.map((s) => (
          <Badge key={s.label} tone={s.tone}>
            {s.label}
          </Badge>
        ))}
      </div>
    </Section>
  );
}

