import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { MessageCircleQuestion } from "lucide-react";
import { Section, useKnowledge } from "../../components/knowledge/editor";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { fmt } from "../../lib/i18n";
import { contextMessages as m } from "../../messages/context";

export const Route = createFileRoute("/_app/context/questions")({ component: CallerQuestions });

/**
 * What callers asked that the agent could not answer, most asked first. "Answer it" adds the
 * question to Answers; publishing marks it resolved by that version. Topics come in plan K2.
 */
function CallerQuestions() {
  const { form, data, canEdit } = useKnowledge();
  const navigate = useNavigate();
  const g = m.gaps;
  if (!data.gapsOn) return <p className="text-sm text-muted-foreground">{m.questionsOff}</p>;
  return (
    <div className="max-w-3xl">
      <form.Subscribe selector={(s) => s.values.faqs}>
        {(faqs) => {
          const added = new Set(faqs.flatMap((f) => f.gapIds ?? []));
          return (
            <Section title={g.title} help={g.intro} testId="gaps-panel">
              {data.gaps.length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                  <MessageCircleQuestion className="size-6" aria-hidden />
                  {g.none}
                </div>
              ) : (
                <ul className="divide-y divide-border rounded-md border border-border">
                  {data.gaps.map((gap) => {
                    const isAdded = gap.ids.every((id) => added.has(id));
                    return (
                      <li key={gap.ids[0]} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3 text-sm" data-testid="gap">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="font-medium">“{gap.question}”</div>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <Badge tone="warn">{g.times(gap.ids.length)}</Badge>
                            {gap.calls.slice(0, 3).map((c) => (
                              <Link key={c.id} to="/calls/$callId" params={{ callId: c.id }} className="text-primary hover:underline">
                                {g.openCall(fmt.dateTime(c.startedAt, { dateStyle: "short" }))}
                              </Link>
                            ))}
                          </div>
                        </div>
                        {canEdit &&
                          (isAdded ? (
                            <span className="text-xs text-ok">{g.added}</span>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              data-testid="gap-answer"
                              onClick={() => {
                                form.setFieldValue("faqs", [...form.getFieldValue("faqs"), { question: gap.question, answer: "", gapIds: gap.ids }]);
                                void navigate({ to: "/context/answers" });
                              }}
                            >
                              {g.add}
                            </Button>
                          ))}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Section>
          );
        }}
      </form.Subscribe>
    </div>
  );
}
