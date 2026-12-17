// Knowledge area (plan K1): one draft shared by every tab. The layout route owns the form and the
// save and publish bar; each tab renders its own fields from it, so unsaved edits survive moving
// between tabs and are saved and published together.
import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import type { AgentLanguage, AgentStyle, BusinessProfile } from "@vap/context";
import { createContext, useContext, useState, type ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card";
import { Input, Select, Textarea } from "../ui/input";
import { contextMessages as m } from "../../messages/context";
import { discardContextDraft, getContext, profileSchema, publishContext, saveContextDraft } from "../../server/fns";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";

export type KnowledgeData = Awaited<ReturnType<typeof getContext>>;
export type Version = KnowledgeData["versions"][number];
export type Gap = KnowledgeData["gaps"][number];

/** A topic's name in the portal's language: a known kind is translated, others keep their label. */
/** Text a template asks the business to replace, e.g. "[list the cities]". */
export const PLACEHOLDER = /\[[^\]]+\]/;

/** An industry's name in the portal's language; unknown keys are shown readable. */
export const industryName = (key: string) => m.templates.industries[key] ?? key.replace(/_/g, " ");

export const topicName = (t: { kind: string | null; label: string }) => (t.kind ? (m.topics.kinds[t.kind] ?? t.label) : t.label);

export interface FormValues {
  name: string;
  location: string;
  website: string;
  publicPhone: string;
  publishedHours: string;
  services: string;
  sectors: string;
  faqs: Array<{ question: string; answer: string; gapIds?: string[]; templateId?: string }>;
  greetingDisclosure: string;
  industry: string;
  englishOnRequest: boolean;
  language: string;
  style: string;
  enabledTools: string[];
  note: string;
}

export const lines = (text: string) =>
  text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);

export const toForm = (p: BusinessProfile, note: string | null, enabledTools: string[] = []): FormValues => ({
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
  englishOnRequest: Boolean(p.englishOnRequest),
  language: p.language ?? "",
  style: p.style ?? "",
  industry: p.industry ?? "",
  note: note ?? "",
});

export const toProfile = (v: FormValues, businessId: string): BusinessProfile => ({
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
  ...(v.englishOnRequest && v.language !== "en-US" ? { englishOnRequest: true } : {}),
  ...(v.language ? { language: v.language as AgentLanguage } : {}),
  ...(v.style ? { style: v.style as AgentStyle } : {}),
  ...(v.industry ? { industry: v.industry } : {}),
  // Only answered questions reach the agent; none at all keeps the instructions as before.
  ...(v.faqs.some((f) => f.question.trim() && f.answer.trim())
    ? { faqs: v.faqs.filter((f) => f.question.trim() && f.answer.trim()).map((f) => ({ question: f.question.trim(), answer: f.answer.trim() })) }
    : {}),
});

/** The draft form; its type is named once below because TanStack Form's generics are long. */
function useKnowledgeForm(start: Version, draft: Version | undefined, onDone: (message: string) => void, setBusy: (b: "" | "save" | "publish") => void) {
  const queryClient = useQueryClient();
  return useForm({
    defaultValues: toForm(start.profile, draft?.note ?? null, start.enabledTools),
    onSubmit: async ({ value }) => {
      setBusy("save");
      onDone("");
      try {
        const profile = toProfile(value, start.profile.businessId);
        // Gaps answered by this draft: those whose answer row came from Caller questions and has an answer.
        const resolvesGaps = [...new Set([...(draft?.resolvesGaps ?? []), ...value.faqs.filter((f) => f.answer.trim()).flatMap((f) => f.gapIds ?? [])])];
        await saveContextDraft({
          data: {
            profile: { ...profile, services: [...profile.services], sectors: [...profile.sectors], faqs: profile.faqs?.map((f) => ({ ...f })) },
            note: value.note || undefined,
            resolvesGaps,
            enabledTools: value.enabledTools,
          },
        });
        await queryClient.invalidateQueries({ queryKey: ["context"] });
      } catch (e) {
        onDone((e as Error).message);
      } finally {
        setBusy("");
      }
    },
  });
}

export type KnowledgeForm = ReturnType<typeof useKnowledgeForm>;

interface KnowledgeState {
  form: KnowledgeForm;
  data: KnowledgeData;
  start: Version;
  draft?: Version;
  live?: Version;
  businessId: string;
  canEdit: boolean;
  canPublish: boolean;
  busy: "" | "save" | "publish";
  message: string;
  setMessage: (m: string) => void;
  publish: () => Promise<void>;
  discard: () => Promise<void>;
}

const Ctx = createContext<KnowledgeState | null>(null);

export function useKnowledge(): KnowledgeState {
  const k = useContext(Ctx);
  if (!k) throw new Error("useKnowledge outside the Knowledge area");
  return k;
}

export function KnowledgeProvider({ data, start, draft, live, children }: { data: KnowledgeData; start: Version; draft?: Version; live?: Version; children: ReactNode }) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<"" | "save" | "publish">("");
  const [message, setMessage] = useState("");
  const form = useKnowledgeForm(start, draft, setMessage, setBusy);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["context"] });
  const publish = async () => {
    if (!window.confirm(m.confirmPublish)) return;
    setBusy("publish");
    try {
      const { version } = await publishContext({ data: { tenantId: start.profile.businessId } });
      await refresh();
      setMessage(m.publishedOk(version));
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy("");
    }
  };
  const discard = async () => {
    await discardContextDraft({ data: { tenantId: start.profile.businessId } });
    await refresh();
  };
  return (
    <Ctx.Provider
      value={{ form, data, start, draft, live, businessId: start.profile.businessId, canEdit: data.canEdit, canPublish: data.canPublish, busy, message, setMessage, publish, discard }}
    >
      {children}
    </Ctx.Provider>
  );
}

type TextName = "name" | "location" | "website" | "publicPhone" | "publishedHours" | "services" | "sectors" | "greetingDisclosure" | "note";

/** A text field bound to the shared draft, checked with the same schema the server uses. */
export function TextField({ name, label, multiline, rows, placeholder, className }: { name: TextName; label: string; multiline?: boolean; rows?: number; placeholder?: string; className?: string }) {
  const { form, businessId, canEdit } = useKnowledge();
  return (
    <form.Field
      name={name}
      validators={{
        onChange: ({ value }) => {
          if (name === "note") return undefined;
          const probe = toProfile({ ...form.state.values, [name]: value }, businessId);
          const result = profileSchema.safeParse(probe);
          const issue = result.success ? undefined : result.error.issues.find((i) => i.path[0] === name);
          return issue?.message;
        },
      }}
    >
      {(f) => (
        <label className={cn("block space-y-1.5", className)}>
          <span className="text-sm font-medium">{label}</span>
          {multiline ? (
            <Textarea
              className="w-full"
              rows={rows ?? 3}
              placeholder={placeholder}
              value={f.state.value}
              disabled={!canEdit}
              onChange={(e) => f.handleChange(e.target.value)}
              onBlur={f.handleBlur}
              name={name}
            />
          ) : (
            <Input className="w-full" placeholder={placeholder} value={f.state.value} disabled={!canEdit} onChange={(e) => f.handleChange(e.target.value)} onBlur={f.handleBlur} name={name} />
          )}
          {f.state.meta.errors.length > 0 && <span className="text-xs text-live">{f.state.meta.errors.join(", ")}</span>}
        </label>
      )}
    </form.Field>
  );
}

/** A titled card with a one-line explanation: the building block of every tab. */
export function Section({ title, help, action, children, testId }: { title: string; help?: string; action?: ReactNode; children: ReactNode; testId?: string }) {
  return (
    <Card data-testid={testId}>
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle>{title}</CardTitle>
          {help && <CardDescription>{help}</CardDescription>}
        </div>
        {action}
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

/** Save and publish, visible on every tab; sticks to the bottom once there is something to save or publish. */
export function PublishBar() {
  const { form, data, draft, live, canEdit, canPublish, busy, publish, discard } = useKnowledge();
  if (!canEdit) return null;
  return (
    <form.Subscribe selector={(s) => [s.canSubmit, s.isDirty] as const}>
      {([canSubmit, isDirty]) => (
        <div
          className={cn("z-10 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface p-3", (isDirty || draft) && "sticky bottom-3 shadow-lg")}
          data-testid="publish-bar"
        >
          <span className={cn("mr-auto text-sm", isDirty ? "text-warn" : "text-muted-foreground")} data-testid="publish-state">
            {isDirty ? m.bar.unsaved : data.pendingReview ? "Pending owner review" : draft ? m.bar.draft(draft.version) : live ? m.bar.live(live.version) : ""}
          </span>
          <form.Field name="note">
            {(f) => (
              <Input
                aria-label={m.fields.note}
                placeholder={m.fields.note}
                className="hidden w-64 sm:block"
                value={f.state.value}
                onChange={(e) => f.handleChange(e.target.value)}
                name="note"
              />
            )}
          </form.Field>
          {draft && !data.partner && (
            <Button type="button" variant="ghost" disabled={!!busy} onClick={() => void discard()}>
              {m.actions.discard}
            </Button>
          )}
          <Button type="submit" variant={draft && canPublish ? "secondary" : "default"} disabled={!canSubmit || !!busy || (!isDirty && !!draft)}>
            {busy === "save" ? m.actions.saving : data.partner ? "Submit for approval" : m.actions.save}
          </Button>
          {draft && canPublish && (
            <Button type="button" disabled={!!busy || isDirty} onClick={() => void publish()} data-testid="publish">
              {busy === "publish" ? m.actions.publishing : m.actions.publish}
            </Button>
          )}
        </div>
      )}
    </form.Subscribe>
  );
}

/** The business's type, which picks its suggested questions; options come from the template library. */
export function IndustrySelect({ className }: { className?: string }) {
  const { form, data, canEdit } = useKnowledge();
  const industries = [...new Set(["pest_control", "plumbing", "cleaning", ...data.templates.map((t) => t.industry)])];
  return (
    <form.Field name="industry">
      {(f) => (
        <label className={cn("block space-y-1.5", className)}>
          <span className="text-sm font-medium">{m.templates.industry}</span>
          <Select className="w-full sm:w-72" name="industry" value={f.state.value} disabled={!canEdit} onChange={(e) => f.handleChange(e.target.value)}>
            <option value="">—</option>
            {industries.map((i) => (
              <option key={i} value={i}>
                {industryName(i)}
              </option>
            ))}
            <option value="other">{industryName("other")}</option>
          </Select>
        </label>
      )}
    </form.Field>
  );
}

