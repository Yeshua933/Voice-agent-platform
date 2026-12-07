import { createFileRoute } from "@tanstack/react-router";
import { Lightbulb, Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { IndustrySelect, PLACEHOLDER, Section, industryName, useKnowledge } from "../../components/knowledge/editor";
import { agentLanguage, type AgentLanguage } from "@vap/context";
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
          <div className="max-w-3xl space-y-4">
            <Suggestions />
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
                    {(faq.gapIds || faq.templateId || PLACEHOLDER.test(faq.answer)) && (
                      <div className="flex flex-wrap gap-2">
                        {faq.gapIds && <Badge tone="info">{m.faqs.fromGap}</Badge>}
                        {faq.templateId && <Badge tone="neutral">{m.templates.fromTemplate}</Badge>}
                        {PLACEHOLDER.test(faq.answer) && (
                          <Badge tone="warn" data-testid="needs-words">
                            {m.templates.needsWords}
                          </Badge>
                        )}
                      </div>
                    )}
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

/** Template questions for the business's type and agent language that it has not added yet. */
function Suggestions() {
  const { form, data, canEdit } = useKnowledge();
  if (!data.templatesOn || !canEdit) return null;
  return (
    <form.Subscribe selector={(st) => [st.values.industry, st.values.language, st.values.faqs] as const}>
      {([industry, language, faqs]) => {
        const lang = agentLanguage({ language: (language || undefined) as AgentLanguage | undefined });
        const have = new Set(faqs.flatMap((f) => [fold(f.question.trim()), f.templateId ?? ""]));
        const pending = data.templates.filter((t) => t.industry === industry && t.language === lang && !have.has(t.id) && !have.has(fold(t.question.trim())));
        const add = (ts: typeof pending) => form.setFieldValue("faqs", [...form.getFieldValue("faqs"), ...ts.map((t) => ({ question: t.question, answer: t.answer, templateId: t.id }))]);
        return (
          <Section
            title={industry && industry !== "other" ? m.templates.title(industryName(industry)) : m.templates.industry}
            help={m.templates.help}
            testId="suggestions"
            action={
              pending.length > 1 && (
                <Button type="button" size="sm" variant="secondary" onClick={() => add(pending)} data-testid="suggestions-add-all">
                  {m.templates.addAll(pending.length)}
                </Button>
              )
            }
          >
            {!industry ? (
              <div className="space-y-3">
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Lightbulb className="size-4" aria-hidden />
                  {m.templates.choose}
                </p>
                <IndustrySelect />
              </div>
            ) : pending.length === 0 ? (
              <p className="text-sm text-muted-foreground">{m.templates.none}</p>
            ) : (
              <ul className="divide-y divide-border rounded-md border border-border">
                {pending.map((t) => (
                  <li key={t.id} className="flex items-start gap-3 p-3 text-sm" data-testid="suggestion">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="font-medium">{t.question}</div>
                      <div className="text-xs text-muted-foreground">{t.answer}</div>
                    </div>
                    <Button type="button" size="sm" variant="secondary" onClick={() => add([t])} data-testid="suggestion-add">
                      <Plus className="size-4" aria-hidden />
                      {m.templates.add}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        );
      }}
    </form.Subscribe>
  );
}

