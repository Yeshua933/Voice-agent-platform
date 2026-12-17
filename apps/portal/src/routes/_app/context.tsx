import { useQuery } from "@tanstack/react-query";
import { Link, Outlet, createFileRoute, notFound } from "@tanstack/react-router";
import { Badge } from "../../components/ui/badge";
import { canAny } from "../../components/shell/nav";
import { KnowledgeProvider, PublishBar, useKnowledge } from "../../components/knowledge/editor";
import { contextMessages as m } from "../../messages/context";
import { getContext } from "../../server/fns";

/**
 * Knowledge (plan K1): what the agent knows, in tabs. This layout owns the one shared draft and
 * the save and publish bar; each tab is a child route that edits part of it.
 */
export const Route = createFileRoute("/_app/context")({
  beforeLoad: ({ context }) => {
    if (!canAny(context.shell, ["context:read"])) throw notFound();
  },
  component: KnowledgeLayout,
});

function KnowledgeLayout() {
  const { shell } = Route.useRouteContext();
  const query = useQuery({ queryKey: ["context", shell.active?.tenantId], queryFn: () => getContext() });
  if (!query.data) return <p className="text-muted-foreground">…</p>;
  const draft = query.data.versions.find((v) => v.status === "draft");
  const live = query.data.versions.find((v) => v.status === "published");
  const start = draft ?? live;
  if (!start) return <p>No context yet.</p>;
  // Re-mount the draft when the version it starts from changes (save, publish, restore).
  return (
    <KnowledgeProvider key={`${start.id}:${start.createdAt}`} data={query.data} start={start} draft={draft} live={live}>
      <KnowledgeFrame />
    </KnowledgeProvider>
  );
}

function KnowledgeFrame() {
  const { form, draft, live, canEdit, canPublish, message, data } = useKnowledge();
  const openQuestions = data.gaps.length; // topics needing an answer
  const tabs = [
    { to: "/context", label: m.tabs.overview, exact: true },
    { to: "/context/business", label: m.tabs.business },
    { to: "/context/answers", label: m.tabs.answers, count: "answers" as const },
    ...(data.gapsOn ? [{ to: "/context/questions", label: m.tabs.questions, count: "questions" as const }] : []),
    { to: "/context/agent", label: m.tabs.agent },
    { to: "/context/publish", label: m.tabs.publish },
  ];
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void form.handleSubmit();
      }}
      data-testid="context-form"
    >
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold">{m.title}</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{data.partner ? "Submit proposed changes for owner review. The live agent and shared draft stay unchanged until approval." : canEdit ? (canPublish ? m.intro : `${m.intro} ${m.draftOnly}`) : m.readOnly}</p>
        </div>
        <div className="flex gap-2">
          {live && <Badge tone="ok">{m.liveBadge(live.version)}</Badge>}
          {draft && <Badge tone="warn">{m.draftBadge(draft.version)}</Badge>}
        </div>
      </div>
      <nav className="-mx-1 flex gap-1 overflow-x-auto border-b border-border px-1" aria-label={m.title} data-testid="knowledge-tabs">
        {tabs.map((t) => (
          <Link
            key={t.to}
            to={t.to}
            activeOptions={{ exact: Boolean(t.exact) }}
            className="-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent px-2 pb-2 pt-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            activeProps={{ className: "!border-primary !text-foreground", "aria-current": "page" }}
          >
            {t.label}
            {t.count === "answers" && (
              <form.Subscribe selector={(s) => s.values.faqs.filter((f) => f.question.trim() && f.answer.trim()).length}>
                {(n) => <Badge tone="neutral">{n}</Badge>}
              </form.Subscribe>
            )}
            {t.count === "questions" && openQuestions > 0 && <Badge tone="warn">{openQuestions}</Badge>}
          </Link>
        ))}
      </nav>
      {message && (
        <p role="status" className="rounded-md border border-primary/25 bg-primary-soft p-3 text-sm" data-testid="context-message">
          {message}
        </p>
      )}
      <Outlet />
      <PublishBar />
    </form>
  );
}
