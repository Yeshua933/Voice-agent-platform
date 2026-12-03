import { useForm } from "@tanstack/react-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { buildInstructions, type BusinessProfile } from "@vap/context";
import { useMemo, useState } from "react";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { approxTokens, diffLines } from "../../lib/diff";
import { cn } from "../../lib/utils";
import { contextMessages as m } from "../../messages/context";
import { discardContextDraft, getContext, profileSchema, publishContext, restoreContextVersion, saveContextDraft } from "../../server/fns";

export const Route = createFileRoute("/_app/context")({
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
  note: string;
}

const lines = (text: string) => text.split("\n").map((s) => s.trim()).filter(Boolean);
const toForm = (p: BusinessProfile, note: string | null): FormValues => ({
  name: p.name,
  location: p.location,
  website: p.website,
  publicPhone: p.publicPhone,
  publishedHours: p.publishedHours,
  services: p.services.join("\n"),
  sectors: p.sectors.join("\n"),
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
  return <Editor key={`${start.id}:${start.createdAt}`} start={start} draft={draft} live={live} versions={query.data.versions} canEdit={query.data.canEdit} />;
}

function Editor({ start, draft, live, versions, canEdit }: { start: Version; draft?: Version; live?: Version; versions: Version[]; canEdit: boolean }) {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<"" | "save" | "publish">("");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["context"] });

  const form = useForm({
    defaultValues: toForm(start.profile, draft?.note ?? null),
    onSubmit: async ({ value }) => {
      setBusy("save");
      setMessage("");
      try {
        const profile = toProfile(value, start.profile.businessId);
        await saveContextDraft({ data: { profile: { ...profile, services: [...profile.services], sectors: [...profile.sectors] }, note: value.note || undefined } });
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

  const field = (name: keyof FormValues, label: string, opts: { multiline?: boolean; rows?: number } = {}) => (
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
        <label className="block space-y-1">
          <span className="text-sm">{label}</span>
          {opts.multiline ? (
            <textarea
              className="w-full rounded-md border border-border bg-background p-2 text-sm"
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

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">{m.title}</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{canEdit ? m.intro : m.readOnly}</p>
      </div>
      {message && (
        <p role="status" className="rounded-md border border-border bg-muted p-2 text-sm" data-testid="context-message">
          {message}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-[220px_1fr_1fr]">
        <Versions versions={versions} canEdit={canEdit} onRestored={refresh} />

        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            void form.handleSubmit();
          }}
          data-testid="context-form"
        >
          <fieldset className="space-y-3">
            <legend className="mb-1 font-medium">{m.sections.profile}</legend>
            {field("name", m.fields.name)}
            {field("location", m.fields.location)}
            {field("website", m.fields.website)}
            {field("publicPhone", m.fields.publicPhone)}
          </fieldset>
          <fieldset className="space-y-3">
            <legend className="mb-1 font-medium">{m.sections.hours}</legend>
            {field("publishedHours", m.fields.publishedHours, { multiline: true, rows: 2 })}
          </fieldset>
          <fieldset className="space-y-3">
            <legend className="mb-1 font-medium">{m.sections.services}</legend>
            {field("services", m.fields.services, { multiline: true, rows: 4 })}
            {field("sectors", m.fields.sectors, { multiline: true, rows: 4 })}
          </fieldset>
          {canEdit && (
            <>
              {field("note", m.fields.note)}
              <form.Subscribe selector={(s) => [s.canSubmit, s.isDirty] as const}>
                {([canSubmit, isDirty]) => (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="submit" disabled={!canSubmit || !!busy || (!isDirty && !!draft)}>
                      {busy === "save" ? m.actions.saving : m.actions.save}
                    </Button>
                    {draft && (
                      <Button type="button" variant="outline" disabled={!!busy || isDirty} onClick={() => void publish()} data-testid="publish">
                        {busy === "publish" ? m.actions.publishing : m.actions.publish}
                      </Button>
                    )}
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
                    {isDirty && <span className="text-xs text-warn">{m.unsaved}</span>}
                  </div>
                )}
              </form.Subscribe>
            </>
          )}
        </form>

        <form.Subscribe selector={(s) => s.values}>
          {(values) => <Preview profile={toProfile(values, start.profile.businessId)} liveInstructions={live?.instructions ?? ""} />}
        </form.Subscribe>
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
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-medium">{m.preview}</h2>
          <span className="text-xs text-muted-foreground" title={m.tokensHelp} data-testid="tokens">
            {m.tokens(approxTokens(instructions))}
          </span>
        </div>
        <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-muted p-2 text-xs" data-testid="preview">
          {instructions}
        </pre>
      </div>
      <div>
        <h2 className="font-medium">{m.changes}</h2>
        {!changed ? (
          <p className="text-sm text-muted-foreground">{m.noChanges}</p>
        ) : (
          <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded-md border border-border p-2 text-xs" data-testid="diff">
            {diff
              .filter((d) => d.kind !== "same")
              .map((d, i) => (
                <div key={i} className={cn(d.kind === "added" ? "text-ok" : "text-live line-through")}>
                  {d.kind === "added" ? "+ " : "− "}
                  {d.text}
                </div>
              ))}
          </pre>
        )}
      </div>
    </section>
  );
}

function Versions({ versions, canEdit, onRestored }: { versions: Version[]; canEdit: boolean; onRestored: () => Promise<void> }) {
  return (
    <section aria-label={m.versions} className="order-last lg:order-first">
      <h2 className="mb-2 font-medium">{m.versions}</h2>
      <ol className="space-y-2 text-sm" data-testid="versions">
        {versions.map((v) => (
          <li key={v.id} className="rounded-md border border-border p-2">
            <div className="flex items-center justify-between">
              <span className="font-medium">v{v.version}</span>
              <Badge className={cn(v.status === "published" && "border-ok text-ok", v.status === "draft" && "border-warn text-warn")}>{m.status[v.status]}</Badge>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {v.status === "published" && v.publishedAt ? m.by(v.publishedBy, v.publishedAt) : m.by(v.createdBy, v.createdAt)}
            </div>
            {v.note && <div className="mt-1 text-xs">{v.note}</div>}
            {canEdit && v.status === "archived" && (
              <Button
                variant="ghost"
                size="sm"
                className="mt-1 px-0 text-primary"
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
    </section>
  );
}
