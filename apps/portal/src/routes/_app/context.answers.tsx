import { createFileRoute } from "@tanstack/react-router";
import { Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { Section, useKnowledge } from "../../components/knowledge/editor";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Input, Textarea } from "../../components/ui/input";
import { contextMessages as m } from "../../messages/context";

export const Route = createFileRoute("/_app/context/answers")({ component: Answers });

const fold = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/** Common questions and the answers the agent repeats word for word, searchable. */
function Answers() {
  const { form, canEdit } = useKnowledge();
  const [search, setSearch] = useState("");
  return (
    <form.Field name="faqs">
      {(f) => {
        const all = f.state.value.map((faq, i) => ({ faq, i }));
        const shown = search.trim() ? all.filter(({ faq }) => fold(`${faq.question} ${faq.answer}`).includes(fold(search.trim()))) : all;
        const set = (i: number, patch: Partial<(typeof f.state.value)[number]>) => f.handleChange(f.state.value.map((x, j) => (j === i ? { ...x, ...patch } : x)));
        return (
          <div className="max-w-3xl">
            <Section
              title={m.sections.faqs}
              help={m.faqs.intro}
              testId="faqs"
              action={
                canEdit && (
                  <Button type="button" size="sm" onClick={() => f.handleChange([...f.state.value, { question: "", answer: "" }])}>
                    <Plus className="size-4" aria-hidden />
                    {m.faqs.add}
                  </Button>
                )
              }
            >
              {all.length > 0 && (
                <div className="flex items-center gap-3">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
                    <Input type="search" aria-label={m.answersSearch} placeholder={m.answersSearch} className="w-full pl-8" value={search} onChange={(e) => setSearch(e.target.value)} />
                  </div>
                  <span className="text-xs text-muted-foreground">{m.answersCount(all.length)}</span>
                </div>
              )}
              {all.length === 0 && <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{m.answersNone}</p>}
              {all.length > 0 && shown.length === 0 && <p className="text-sm text-muted-foreground">{m.answersNoMatch}</p>}
              <ul className="space-y-3">
                {shown.map(({ faq, i }) => (
                  <li key={i} className="space-y-2 rounded-md border border-border bg-canvas p-3" data-testid="faq-row">
                    <div className="flex items-center gap-2">
                      <Input
                        aria-label={m.faqs.question}
                        placeholder={m.faqs.question}
                        className="w-full font-medium"
                        disabled={!canEdit}
                        value={faq.question}
                        onChange={(e) => set(i, { question: e.target.value })}
                      />
                      {canEdit && (
                        <Button type="button" size="sm" variant="ghost" aria-label={m.faqs.remove} title={m.faqs.remove} onClick={() => f.handleChange(f.state.value.filter((_, j) => j !== i))}>
                          <Trash2 className="size-4" aria-hidden />
                        </Button>
                      )}
                    </div>
                    <Textarea
                      aria-label={m.faqs.answer}
                      placeholder={m.faqs.answer}
                      className="w-full"
                      rows={2}
                      disabled={!canEdit}
                      value={faq.answer}
                      onChange={(e) => set(i, { answer: e.target.value })}
                      data-testid="faq-answer"
                    />
                    {faq.gapIds && <Badge tone="info">{m.faqs.fromGap}</Badge>}
                  </li>
                ))}
              </ul>
            </Section>
          </div>
        );
      }}
    </form.Field>
  );
}
