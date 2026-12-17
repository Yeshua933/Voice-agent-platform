import { useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ChevronDown, ChevronUp, MessageCircleQuestion, MoreHorizontal } from "lucide-react";
import { useState } from "react";
import { Section, topicName, useKnowledge, type KnowledgeData } from "../../components/knowledge/editor";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "../../components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../../components/ui/dropdown-menu";
import { Input, Select } from "../../components/ui/input";
import { toast } from "../../components/ui/toaster";
import { fmt } from "../../lib/i18n";
import { cn } from "../../lib/utils";
import { contextMessages as m } from "../../messages/context";
import { updateTopic } from "../../server/fns";

export const Route = createFileRoute("/_app/context/questions")({ component: CallerQuestions });

type Topic = KnowledgeData["topics"][number];
type Filter = "open" | "answered" | "dismissed" | "all";

const inFilter = (t: Topic, f: Filter) =>
  f === "all" ||
  (f === "open" && (t.status === "new" || t.status === "reopened") && t.openIds.length > 0) ||
  (f === "answered" && (t.status === "answered" || t.status === "confirmed")) ||
  (f === "dismissed" && t.status === "dismissed");

const STATUS_TONE: Record<string, "info" | "warn" | "ok" | "neutral"> = { new: "info", reopened: "warn", answered: "ok", confirmed: "ok", dismissed: "neutral" };

/**
 * What callers asked that the agent could not answer, grouped into topics (Knowledge plan K2).
 * A topic is answered once, dismissed with a reason, merged or split; it reopens if callers keep asking.
 */
function CallerQuestions() {
  const { form, data, canEdit } = useKnowledge();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>("open");
  const [dialog, setDialog] = useState<null | { kind: "dismiss" | "merge" | "rename"; topic: Topic }>(null);
  if (!data.gapsOn) return <p className="text-sm text-muted-foreground">{m.questionsOff}</p>;
  const t = m.topics;
  const topics = data.topics;
  const shown = topics.filter((x) => inFilter(x, filter));
  const act = async (payload: Parameters<typeof updateTopic>[0]["data"]) => {
    try {
      await updateTopic({ data: payload });
      await queryClient.invalidateQueries({ queryKey: ["context"] });
      setDialog(null);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const answer = (topic: Topic) => {
    form.setFieldValue("faqs", [...form.getFieldValue("faqs"), { question: topic.example, answer: "", gapIds: topic.openIds }]);
    void navigate({ to: "/context/answers" });
  };

  return (
    <div className="max-w-3xl">
      <form.Subscribe selector={(s) => s.values.faqs}>
        {(faqs) => {
          const added = new Set(faqs.flatMap((f) => f.gapIds ?? []));
          return (
            <Section title={m.gaps.title} help={m.gaps.intro} testId="gaps-panel">
              <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1" role="tablist" aria-label={m.gaps.title}>
                {(["open", "answered", "dismissed", "all"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    role="tab"
                    aria-selected={filter === f}
                    onClick={() => setFilter(f)}
                    className={cn("flex items-center gap-1.5 rounded-md px-3 py-1 text-sm", filter === f ? "bg-surface font-medium shadow-sm" : "text-muted-foreground hover:text-foreground")}
                    data-testid={`topic-filter-${f}`}
                  >
                    {t.filters[f]}
                    <span className="text-xs tabular-nums text-muted-foreground">{topics.filter((x) => inFilter(x, f)).length}</span>
                  </button>
                ))}
              </div>
              {shown.length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                  <MessageCircleQuestion className="size-6" aria-hidden />
                  {filter === "answered" ? t.noneAnswered : filter === "dismissed" ? t.noneDismissed : m.gaps.none}
                </div>
              ) : (
                <ul className="space-y-3">
                  {shown.map((topic) => (
                    <TopicCard
                      key={topic.id}
                      topic={topic}
                      canEdit={canEdit && !data.partner}
                      isAdded={topic.openIds.length > 0 && topic.openIds.every((id) => added.has(id))}
                      onAnswer={() => answer(topic)}
                      onDialog={(kind) => setDialog({ kind, topic })}
                      onRestore={() => act({ action: "restore", topicId: topic.id })}
                      onSplit={(questionId) => act({ action: "split", questionId })}
                    />
                  ))}
                </ul>
              )}
            </Section>
          );
        }}
      </form.Subscribe>
      <TopicDialog dialog={dialog} topics={topics} onClose={() => setDialog(null)} onSubmit={act} />
    </div>
  );
}

function TopicCard({
  topic,
  canEdit,
  isAdded,
  onAnswer,
  onDialog,
  onRestore,
  onSplit,
}: {
  topic: Topic;
  canEdit: boolean;
  isAdded: boolean;
  onAnswer: () => void;
  onDialog: (kind: "dismiss" | "merge" | "rename") => void;
  onRestore: () => void;
  onSplit: (questionId: string) => void;
}) {
  const t = m.topics;
  const [open, setOpen] = useState(false);
  const needsAnswer = (topic.status === "new" || topic.status === "reopened") && topic.openIds.length > 0;
  return (
    <li className="rounded-lg border border-border bg-canvas" data-testid="gap" data-topic-status={topic.status}>
      <div className="flex flex-wrap items-start gap-3 p-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium" data-testid="topic-name">
              {topicName(topic)}
            </span>
            <Badge tone={STATUS_TONE[topic.status]}>
              {topic.status === "answered" && topic.answeredVersion ? t.answeredIn(topic.answeredVersion) : t.status[topic.status]}
            </Badge>
          </div>
          {topic.example.trim() !== topicName(topic).trim() && <p className="text-sm">“{topic.example}”</p>}
          <p className="text-xs text-muted-foreground">{t.meta(topic.callCount, fmt.dateTime(topic.lastSeenAt, { dateStyle: "medium" }))}</p>
          {topic.status === "reopened" && <p className="text-xs text-warn">{t.reopenedHelp}</p>}
          {topic.status === "dismissed" && topic.dismissReason && <p className="text-xs text-muted-foreground">{t.dismissedBecause(topic.dismissReason)}</p>}
        </div>
        {canEdit && (
          <div className="flex items-center gap-1">
            {needsAnswer &&
              (isAdded ? (
                <span className="text-xs text-ok">{m.gaps.added}</span>
              ) : (
                <Button type="button" size="sm" onClick={onAnswer} data-testid="gap-answer">
                  {t.answer}
                </Button>
              ))}
            {topic.status === "dismissed" && (
              <Button type="button" size="sm" variant="secondary" onClick={onRestore} data-testid="topic-restore">
                {t.restore}
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" size="sm" variant="ghost" aria-label={t.more} data-testid="topic-more">
                  <MoreHorizontal className="size-4" aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => onDialog("rename")}>{t.rename}</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onDialog("merge")}>{t.merge}</DropdownMenuItem>
                {topic.status !== "dismissed" && <DropdownMenuItem onSelect={() => onDialog("dismiss")}>{t.dismiss}</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-1 border-t border-border px-3 py-2 text-left text-xs text-muted-foreground hover:text-foreground"
        aria-expanded={open}
      >
        {open ? <ChevronUp className="size-3.5" aria-hidden /> : <ChevronDown className="size-3.5" aria-hidden />}
        {open ? t.hideQuestions : t.showQuestions(topic.questions.length)}
      </button>
      {open && (
        <ul className="divide-y divide-border border-t border-border text-sm" data-testid="topic-questions">
          {topic.questions.map((q) => (
            <li key={q.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
              <span className="min-w-0 flex-1">“{q.question}”</span>
              {q.callId && (
                <Link to="/calls/$callId" params={{ callId: q.callId }} className="text-xs text-primary hover:underline">
                  {m.gaps.openCall(fmt.dateTime(q.at, { dateStyle: "short" }))}
                </Link>
              )}
              <Badge tone="neutral" title={q.detectorVersion ?? undefined}>
                {t.foundBy(q.detector)}
              </Badge>
              {canEdit && topic.questions.length > 1 && (
                <Button type="button" size="sm" variant="link" className="h-auto p-0 text-xs" onClick={() => onSplit(q.id)}>
                  {t.split}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function TopicDialog({
  dialog,
  topics,
  onClose,
  onSubmit,
}: {
  dialog: null | { kind: "dismiss" | "merge" | "rename"; topic: Topic };
  topics: Topic[];
  onClose: () => void;
  onSubmit: (payload: Parameters<typeof updateTopic>[0]["data"]) => Promise<void>;
}) {
  const t = m.topics;
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const topic = dialog?.topic;
  const others = topics.filter((x) => x.id !== topic?.id);
  const submit = async () => {
    if (!dialog || !topic || !value.trim()) return;
    setBusy(true);
    if (dialog.kind === "dismiss") await onSubmit({ action: "dismiss", topicId: topic.id, reason: value.trim() });
    else if (dialog.kind === "merge") await onSubmit({ action: "merge", topicId: topic.id, intoId: value });
    else await onSubmit({ action: "rename", topicId: topic.id, label: value.trim() });
    setBusy(false);
  };
  return (
    <Dialog
      open={dialog !== null}
      onOpenChange={(o) => {
        if (!o) onClose();
        else setValue("");
      }}
    >
      <DialogContent
        onOpenAutoFocus={() => setValue(dialog?.kind === "rename" && topic ? topicName(topic) : dialog?.kind === "merge" ? (others[0]?.id ?? "") : "")}
        data-testid="topic-dialog"
      >
        <DialogTitle>{dialog?.kind === "dismiss" ? t.dismissTitle : dialog?.kind === "merge" ? t.mergeTitle : t.renameTitle}</DialogTitle>
        {topic && <DialogDescription>{dialog?.kind === "dismiss" ? t.dismissHelp : dialog?.kind === "merge" ? t.mergeHelp : `“${topic.example}”`}</DialogDescription>}
        {dialog?.kind === "dismiss" && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              {t.reasons.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setValue(r)}
                  className={cn("rounded-full border px-3 py-1 text-xs", value === r ? "border-primary bg-primary-soft text-primary" : "border-border hover:bg-accent")}
                >
                  {r}
                </button>
              ))}
            </div>
            <Input aria-label={t.reason} placeholder={t.reason} className="w-full" value={value} onChange={(e) => setValue(e.target.value)} />
          </div>
        )}
        {dialog?.kind === "merge" && (
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">{t.mergeInto}</span>
            <Select className="w-full" value={value} onChange={(e) => setValue(e.target.value)} name="merge-into">
              {others.map((o) => (
                <option key={o.id} value={o.id}>
                  {topicName(o)} · {t.status[o.status]}
                </option>
              ))}
            </Select>
          </label>
        )}
        {dialog?.kind === "rename" && <Input aria-label={t.name} className="w-full" value={value} onChange={(e) => setValue(e.target.value)} />}
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t.cancel}
          </Button>
          <Button type="button" disabled={busy || !value.trim()} onClick={() => void submit()} data-testid="topic-dialog-confirm">
            {dialog?.kind === "dismiss" ? t.dismiss : dialog?.kind === "merge" ? t.merge : t.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
