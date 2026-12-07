import { useForm } from "@tanstack/react-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { notFound, Link, createFileRoute } from "@tanstack/react-router";
import { canAny } from "../../components/shell/nav";
import { TOOL_CATALOG, buildInstructions, type AgentLanguage, type AgentStyle, type BusinessProfile } from "@vap/context";
import { AgentStylePicker } from "../../components/agent-style-picker";
import { useMemo, useState } from "react";
import { Badge } from "../../components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { Checkbox } from "../../components/ui/switch";
import { Button } from "../../components/ui/button";
import { Input, Textarea } from "../../components/ui/input";
import { approxTokens, diffLines } from "../../lib/diff";
import { cn } from "../../lib/utils";
import { contextMessages as m } from "../../messages/context";
import { discardContextDraft, getContext, profileSchema, publishContext, restoreContextVersion, saveContextDraft } from "../../server/fns";
import { currentLocale, fmt } from "../../lib/i18n";

export const Route = createFileRoute("/_app/context")({
  beforeLoad: ({ context }) => {
    if (!canAny(context.shell, ["context:read"])) throw notFound();
  },
  component: ContextPage,
});

type Version = Awaited<ReturnType<typeof getContext>>["versions"][number];

interface FormValues {
  name: string;
  location: string;
  website: string;
  publicPhone: string;
  publishedHours: string;
  services: string;
  sectors: string;
  faqs: Array<{ question: string; answer: string; gapIds?: string[] }>;
  greetingDisclosure: string;
  language: string;
  style: string;
  enabledTools: string[];
  note: string;
}

const lines = (text: string) => text.split("\n").map((s) => s.trim()).filter(Boolean);
const toForm = (p: BusinessProfile, note: string | null, enabledTools: string[] = []): FormValues => ({
  enabledTools,
  name: p.name,
  location: p.location,
  website: p.website,
  publicPhone: p.publicPhone,
  publishedHours: p.publishedHours,
  services: p.services.join("\n"),
  sectors: p.sectors.join("\n"),
  faqs: (p.faqs ?? []).map((f) => ({ question: f.question, answer: f.answer })),
  greetingDisclosure: p.greetingDisclosure ?? "",
  language: p.language ?? "",
  style: p.style ?? "",
  note: note ?? "",
});
const toProfile = (v: FormValues, businessId: string): BusinessProfile => ({
  businessId,
  name: v.name.trim(),
  location: v.location.trim(),
  website: v.website.trim(),
  publicPhone: v.publicPhone.trim(),
  publishedHours: v.publishedHours.trim(),
  services: lines(v.services),
  sectors: lines(v.sectors),
  ...(v.greetingDisclosure.trim() ? { greetingDisclosure: v.greetingDisclosure.trim() } : {}),
  // Kept only once chosen, so a business that never chose keeps the original Spanish agent.
  ...(v.language ? { language: v.language as AgentLanguage } : {}),
  ...(v.style ? { style: v.style as AgentStyle } : {}),
  // Only answered questions reach the agent; none at all keeps the instructions as before.
  ...(v.faqs.some((f) => f.question.trim() && f.answer.trim())
    ? { faqs: v.faqs.filter((f) => f.question.trim() && f.answer.trim()).map((f) => ({ question: f.question.trim(), answer: f.answer.trim() })) }
    : {}),
});

function ContextPage() {
  const { shell } = Route.useRouteContext();
  const query = useQuery({ queryKey: ["context", shell.active?.tenantId], queryFn: () => getContext() });
  if (!query.data) return <p className="text-muted-foreground">…</p>;
  const draft = query.data.versions.find((v) => v.status === "draft");
  const live = query.data.versions.find((v) => v.status === "published");
  const start = draft ?? live;
  if (!start) return <p>No context yet.</p>;
  // Re-mount the editor when the version it starts from changes (save, publish, restore).
  return (
    <Editor
      key={`${start.id}:${start.createdAt}`}
      start={start}
      draft={draft}
      live={live}
      versions={query.data.versions}
      canEdit={query.data.canEdit}
      canPublish={query.data.canPublish}
      gaps={query.data.gaps}
      gapsOn={query.data.gapsOn}
      availableTools={query.data.availableTools}
    />
  );
}

type Gap = Awaited<ReturnType<typeof getContext>>["gaps"][number];

function Editor({
  start,
  draft,
  live,
  versions,
  canEdit,
  canPublish,
  gapsOn,
  availableTools,
  gaps,
}: {
  start: Version;
  draft?: Version;
  live?: Version;
  versions: Version[];
  canEdit: boolean;
  canPublish: boolean;
  gapsOn: boolean;
  availableTools: string[];
  gaps: Gap[];
}) {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<"" | "save" | "publish">("");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["context"] });

  const form = useForm({
    defaultValues: toForm(start.profile, draft?.note ?? null, start.enabledTools),
    onSubmit: async ({ value }) => {
      setBusy("save");
      setMessage("");
      try {
        const profile = toProfile(value, start.profile.businessId);
        // Gaps answered by this draft: those whose FAQ row came from the gaps list and has an answer.
        const resolvesGaps = [
          ...new Set([
            ...(draft?.resolvesGaps ?? []),
            ...value.faqs.filter((f) => f.answer.trim()).flatMap((f) => f.gapIds ?? []),
          ]),
        ];
        await saveContextDraft({
          data: {
            profile: { ...profile, services: [...profile.services], sectors: [...profile.sectors], faqs: profile.faqs?.map((f) => ({ ...f })) },
            note: value.note || undefined,
            resolvesGaps,
            enabledTools: value.enabledTools,
          },
        });
        await refresh();
      } catch (e) {
        setMessage((e as Error).message);
      } finally {
        setBusy("");
      }
    },
  });

  const publish = async () => {
    if (!window.confirm(m.confirmPublish)) return;
    setBusy("publish");
    try {
      const { version } = await publishContext();
      await refresh();
      setMessage(m.publishedOk(version));
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  const field = (name: Exclude<keyof FormValues, "faqs" | "enabledTools" | "language" | "style">, label: string, opts: { multiline?: boolean; rows?: number } = {}) => (
    <form.Field
      name={name}
      validators={{
        onChange: ({ value }) => {
          if (name === "note") return undefined;
          const probe = toProfile({ ...form.state.values, [name]: value }, start.profile.businessId);
          const result = profileSchema.safeParse(probe);
          const issue = result.success ? undefined : result.error.issues.find((i) => i.path[0] === name);
          return issue?.message;
        },
      }}
    >
      {(f) => (
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">{label}</span>
          {opts.multiline ? (
            <Textarea
              className="w-full"
              rows={opts.rows ?? 3}
              value={f.state.value}
              disabled={!canEdit}
              onChange={(e) => f.handleChange(e.target.value)}
              onBlur={f.handleBlur}
              name={name}
            />
          ) : (
            <Input className="w-full" value={f.state.value} disabled={!canEdit} onChange={(e) => f.handleChange(e.target.value)} onBlur={f.handleBlur} name={name} />
          )}
          {f.state.meta.errors.length > 0 && <span className="text-xs text-live">{f.state.meta.errors.join(", ")}</span>}
        </label>
      )}
    </form.Field>
  );

  const section = (key: keyof typeof m.sections, children: React.ReactNode, testId?: string) => (
    <Card data-testid={testId}>
      <CardHeader>
        <CardTitle>{m.sections[key]}</CardTitle>
        <CardDescription>{m.sectionHelp[key]}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold">{m.title}</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{canEdit ? (canPublish ? m.intro : `${m.intro} ${m.draftOnly}`) : m.readOnly}</p>
        </div>
        <div className="flex gap-2">
          {live && <Badge tone="ok">{m.liveBadge(live.version)}</Badge>}
          {draft && <Badge tone="warn">{m.draftBadge(draft.version)}</Badge>}
        </div>
      </div>
      {message && (
        <p role="status" className="rounded-md border border-primary/25 bg-primary-soft p-3 text-sm" data-testid="context-message">
          {message}
        </p>
      )}
      {gapsOn && (
        <form.Subscribe selector={(st) => st.values.faqs}>
          {(faqs) => (
            <GapsPanel
              gaps={gaps}
              canEdit={canEdit}
              addedIds={new Set(faqs.flatMap((f) => f.gapIds ?? []))}
              onAnswer={(gap) => form.setFieldValue("faqs", [...form.getFieldValue("faqs"), { question: gap.question, answer: "", gapIds: gap.ids }])}
            />
          )}
        </form.Subscribe>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void form.handleSubmit();
          }}
          data-testid="context-form"
        >
          {section(
            "profile",
            <div className="grid gap-4 sm:grid-cols-2">
              {field("name", m.fields.name)}
              {field("publicPhone", m.fields.publicPhone)}
              <div className="sm:col-span-2">{field("location", m.fields.location)}</div>
              <div className="sm:col-span-2">{field("website", m.fields.website)}</div>
            </div>,
          )}
          <form.Subscribe selector={(st) => st.values}>
            {(values) =>
              section(
                "agent",
                <AgentStylePicker
                  name={values.name}
                  services={lines(values.services)}
                  greetingDisclosure={values.greetingDisclosure}
                  language={values.language}
                  style={values.style}
                  disabled={!canEdit}
                  onChange={(patch) => {
                    if (patch.language) form.setFieldValue("language", patch.language);
                    if (patch.style) form.setFieldValue("style", patch.style);
                  }}
                />,
                "agent",
              )
            }
          </form.Subscribe>
          {section("hours", field("publishedHours", m.fields.publishedHours, { multiline: true, rows: 2 }))}
          {section(
            "services",
            <div className="grid gap-4 sm:grid-cols-2">
              {field("services", m.fields.services, { multiline: true, rows: 5 })}
              {field("sectors", m.fields.sectors, { multiline: true, rows: 5 })}
            </div>,
          )}
          <form.Field name="faqs">
            {(f) =>
              section(
                "faqs",
                <>
                  <p className="text-xs text-muted-foreground">{m.faqs.intro}</p>
                  {f.state.value.map((faq, i) => (
                    <div key={i} className="space-y-2 rounded-md border border-border bg-canvas p-3" data-testid="faq-row">
                      {faq.gapIds && <Badge tone="info">{m.faqs.fromGap}</Badge>}
                      <Input
                        aria-label={m.faqs.question}
                        placeholder={m.faqs.question}
                        className="w-full"
                        disabled={!canEdit}
                        value={faq.question}
                        onChange={(e) => f.handleChange(f.state.value.map((x, j) => (j === i ? { ...x, question: e.target.value } : x)))}
                      />
                      <Textarea
                        aria-label={m.faqs.answer}
                        placeholder={m.faqs.answer}
                        className="w-full"
                        rows={2}
                        disabled={!canEdit}
                        value={faq.answer}
                        onChange={(e) => f.handleChange(f.state.value.map((x, j) => (j === i ? { ...x, answer: e.target.value } : x)))}
                        data-testid="faq-answer"
                      />
                      {canEdit && (
                        <Button type="button" size="sm" variant="ghost" onClick={() => f.handleChange(f.state.value.filter((_, j) => j !== i))}>
                          {m.faqs.remove}
                        </Button>
                      )}
                    </div>
                  ))}
                  {canEdit && (
                    <Button type="button" size="sm" variant="secondary" onClick={() => f.handleChange([...f.state.value, { question: "", answer: "" }])}>
                      {m.faqs.add}
                    </Button>
                  )}
                </>,
                "faqs",
              )
            }
          </form.Field>
          {section(
            "privacy",
            <>
              {field("greetingDisclosure", m.fields.greetingDisclosure, { multiline: true, rows: 2 })}
              <p className="text-xs text-muted-foreground">{m.privacy.hint}</p>
            </>,
            "privacy",
          )}
          {availableTools.length > 0 && (
            <form.Field name="enabledTools">
              {(f) =>
                section(
                  "tools",
                  <>
                    <p className="text-xs text-muted-foreground">{m.tools.intro}</p>
                    {TOOL_CATALOG.filter((t) => availableTools.includes(t.name)).map((t) => (
                      <label key={t.name} className="flex items-start gap-3 text-sm">
                        <Checkbox
                          className="mt-0.5"
                          disabled={!canEdit}
                          checked={f.state.value.includes(t.name)}
                          onCheckedChange={(on) => f.handleChange(on ? [...f.state.value, t.name] : f.state.value.filter((n) => n !== t.name))}
                          name={`tool-${t.name}`}
                        />
                        <span>
                          <span className="font-mono text-xs">{t.name}</span> — {t.label}
                        </span>
                      </label>
                    ))}
                  </>,
                  "tools",
                )
              }
            </form.Field>
          )}
          {canEdit && (
            <form.Subscribe selector={(s) => [s.canSubmit, s.isDirty] as const}>
              {([canSubmit, isDirty]) => (
                <div className={cn("z-10 space-y-3 rounded-lg border border-border bg-surface p-3", (isDirty || draft) && "sticky bottom-3 shadow-lg")} data-testid="publish-bar">
                  {field("note", m.fields.note)}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn("mr-auto text-sm", isDirty ? "text-warn" : "text-muted-foreground")} data-testid="publish-state">
                      {isDirty ? m.bar.unsaved : draft ? m.bar.draft(draft.version) : live ? m.bar.live(live.version) : ""}
                    </span>
                    {draft && (
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={!!busy}
                        onClick={async () => {
                          await discardContextDraft();
                          await refresh();
                        }}
                      >
                        {m.actions.discard}
                      </Button>
                    )}
                    <Button type="submit" variant={draft && canPublish ? "secondary" : "default"} disabled={!canSubmit || !!busy || (!isDirty && !!draft)}>
                      {busy === "save" ? m.actions.saving : m.actions.save}
                    </Button>
                    {draft && canPublish && (
                      <Button type="button" disabled={!!busy || isDirty} onClick={() => void publish()} data-testid="publish">
                        {busy === "publish" ? m.actions.publishing : m.actions.publish}
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </form.Subscribe>
          )}
        </form>

        <div className="space-y-4 lg:sticky lg:top-18">
          <form.Subscribe selector={(s) => s.values}>
            {(values) => <Preview profile={toProfile(values, start.profile.businessId)} liveInstructions={live?.instructions ?? ""} />}
          </form.Subscribe>
          <Versions versions={versions} canEdit={canEdit} onRestored={refresh} />
        </div>
      </div>
    </div>
  );
}

function Preview({ profile, liveInstructions }: { profile: BusinessProfile; liveInstructions: string }) {
  // Built by the same code the agent uses, so this is exactly what the agent would get.
  const instructions = useMemo(() => buildInstructions(profile), [profile]);
  const diff = useMemo(() => diffLines(liveInstructions, instructions), [liveInstructions, instructions]);
  const changed = diff.some((d) => d.kind !== "same");
  return (
    <section className="min-w-0 space-y-4" aria-label={m.preview}>
      <Card>
        <CardHeader className="flex-row items-baseline justify-between">
          <CardTitle>{m.preview}</CardTitle>
          <span className="text-xs text-muted-foreground" title={m.tokensHelp} data-testid="tokens">
            {m.tokens(approxTokens(instructions))}
          </span>
        </CardHeader>
        <CardContent>
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-3 font-mono text-xs leading-relaxed" data-testid="preview">
            {instructions}
          </pre>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{m.changes}</CardTitle>
        </CardHeader>
        <CardContent>
          {!changed ? (
            <p className="text-sm text-muted-foreground">{m.noChanges}</p>
          ) : (
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap font-mono text-xs leading-relaxed" data-testid="diff">
              {diff
                .filter((d) => d.kind !== "same")
                .map((d, i) => (
                  <div key={i} className={cn("rounded-sm px-1", d.kind === "added" ? "bg-ok/10 text-ok" : "bg-live/10 text-live line-through")}>
                    {d.kind === "added" ? "+ " : "− "}
                    {d.text}
                  </div>
                ))}
            </pre>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function Versions({ versions, canEdit, onRestored }: { versions: Version[]; canEdit: boolean; onRestored: () => Promise<void> }) {
  return (
    <Card aria-label={m.versions}>
      <CardHeader>
        <CardTitle>{m.versions}</CardTitle>
      </CardHeader>
      <ol className="max-h-96 divide-y divide-border overflow-y-auto text-sm" data-testid="versions">
        {versions.map((v) => (
          <li key={v.id} className="px-4 py-3">
            <div className="flex items-center justify-between">
              <span className="font-medium">v{v.version}</span>
              <Badge tone={v.status === "published" ? "ok" : v.status === "draft" ? "warn" : "neutral"}>{m.status[v.status]}</Badge>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {v.status === "published" && v.publishedAt ? m.by(v.publishedBy, v.publishedAt) : m.by(v.createdBy, v.createdAt)}
            </div>
            {v.note && <div className="mt-1 text-xs">{v.note}</div>}
            {canEdit && v.status === "archived" && (
              <Button
                variant="link"
                size="sm"
                className="mt-1"
                onClick={async () => {
                  await restoreContextVersion({ data: { versionId: v.id } });
                  await onRestored();
                }}
              >
                {m.actions.restore}
              </Button>
            )}
          </li>
        ))}
      </ol>
    </Card>
  );
}

/** Questions the agent could not answer, grouped and counted; "Answer it" adds one to the FAQs. */
function GapsPanel({ gaps, canEdit, addedIds, onAnswer }: { gaps: Gap[]; canEdit: boolean; addedIds: Set<string>; onAnswer: (gap: Gap) => void }) {
  const g = m.gaps;
  return (
    <section className="rounded-lg border border-warn/30 bg-warn/5 p-4" aria-label={g.title} data-testid="gaps-panel">
      <h2 className="text-sm font-semibold">{g.title}</h2>
      <p className="mb-2 text-xs text-muted-foreground">{gaps.length ? g.intro : g.none}</p>
      <ul className="space-y-2">
        {gaps.map((gap) => {
          const added = gap.ids.every((id) => addedIds.has(id));
          return (
            <li key={gap.ids[0]} className="flex flex-wrap items-center gap-2 text-sm" data-testid="gap">
              <span className="font-medium">“{gap.question}”</span>
              <Badge>{g.times(gap.ids.length)}</Badge>
              {gap.calls.slice(0, 3).map((c) => (
                <Link key={c.id} to="/calls/$callId" params={{ callId: c.id }} className="text-xs text-primary hover:underline">
                  {g.openCall(fmt.dateTime(c.startedAt, { dateStyle: "short" }))}
                </Link>
              ))}
              {canEdit &&
                (added ? (
                  <span className="text-xs text-ok">{g.added}</span>
                ) : (
                  <Button type="button" size="sm" variant="secondary" onClick={() => onAnswer(gap)} data-testid="gap-answer">
                    {g.add}
                  </Button>
                ))}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
