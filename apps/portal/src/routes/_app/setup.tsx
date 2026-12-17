import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import { buildInstructions, greetingText, type AgentLanguage, type AgentStyle, type BusinessProfile } from "@vap/context";
import { AgentStylePicker } from "../../components/agent-style-picker";
import { Check } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { canAny } from "../../components/shell/nav";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Input, Textarea } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { toast } from "../../components/ui/toaster";
import { cn } from "../../lib/utils";
import { billingMessages } from "../../messages/billing";
import { wizardMessages as m } from "../../messages/wizard";
import { getWizard, publishContext, saveContextDraft, setWizardStep } from "../../server/fns";

/**
 * Onboarding wizard (billing plan B11): from an empty business to published Knowledge without
 * opening the Knowledge page. It edits the same draft the Knowledge page edits, saves at every
 * step and resumes at the step the business reached.
 */
export const Route = createFileRoute("/_app/setup")({
  beforeLoad: ({ context }) => {
    if (context.shell.platformRole!=="partner" && !canAny(context.shell, ["context:edit"])) throw notFound();
  },
  component: Wizard,
});

const STEPS = 6;
// Placeholders a business gets when staff add it (B10): shown as empty fields.
const PLACEHOLDER = /^(pendiente.*|https:\/\/example\.com\/?)$/i;
const clean = (v: string | undefined) => (v && !PLACEHOLDER.test(v.trim()) ? v : "");
const lines = (v: string) =>
  v
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);

interface Form {
  name: string;
  location: string;
  website: string;
  publicPhone: string;
  publishedHours: string;
  services: string;
  sectors: string;
  faqs: Array<{ question: string; answer: string }>;
  greetingDisclosure: string;
  englishOnRequest: boolean;
  language: string;
  style: string;
}

function toForm(p: BusinessProfile | null): Form {
  return {
    name: p?.name ?? "",
    location: clean(p?.location),
    website: clean(p?.website),
    publicPhone: p?.publicPhone ?? "",
    publishedHours: clean(p?.publishedHours),
    services: (p?.services ?? []).filter((s) => !PLACEHOLDER.test(s)).join("\n"),
    sectors: (p?.sectors ?? []).join("\n"),
    faqs: [...(p?.faqs ?? [])],
    greetingDisclosure: p?.greetingDisclosure ?? "",
    englishOnRequest: Boolean(p?.englishOnRequest),
    language: p?.language ?? "",
    style: p?.style ?? "",
  };
}

/** The draft as it is now; an unfinished field keeps the placeholder so the draft stays valid. */
type DraftProfile = Omit<BusinessProfile, "services" | "sectors" | "faqs"> & { services: string[]; sectors: string[]; faqs: Array<{ question: string; answer: string }> };

function toProfile(f: Form, businessId: string): DraftProfile {
  return {
    businessId,
    name: f.name.trim(),
    location: f.location.trim(),
    website: f.website.trim(),
    publicPhone: f.publicPhone.trim(),
    publishedHours: f.publishedHours.trim() || "Pendiente de confirmar",
    services: lines(f.services).length ? lines(f.services) : ["Pendiente"],
    sectors: lines(f.sectors),
    faqs: f.faqs.filter((q) => q.question.trim() && q.answer.trim()),
    greetingDisclosure: f.greetingDisclosure.trim() || undefined,
    ...(f.englishOnRequest && f.language !== "en-US" ? { englishOnRequest: true } : {}),
    language: (f.language || undefined) as AgentLanguage | undefined,
    style: (f.style || undefined) as AgentStyle | undefined,
  };
}

// The seeded pilot includes an unconfirmed-hours note after the hours themselves.
function hasPendingFacts(form: Form) {
  return [form.publishedHours, ...lines(form.services)].some((value) => /pendiente/i.test(value));
}

/** What each step needs before "Save and continue". */
function stepReady(step: number, f: Form): boolean {
  if (step === 0) return Boolean(f.name.trim() && f.publicPhone.trim().length >= 5);
  if (step === 1) return Boolean(f.publishedHours.trim() && lines(f.services).length && !hasPendingFacts(f));
  if (step === 2) return f.faqs.every((item) => Boolean(item.question.trim()) === Boolean(item.answer.trim()));
  if (step === 3) return Boolean(f.greetingDisclosure.trim());
  return true;
}

function Field({ id, label, help, children }: { id: string; label: string; help?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="block">
        {label}
      </Label>
      {children}
      {help && <p className="text-xs text-muted-foreground">{help}</p>}
    </div>
  );
}

function Wizard() {
  const { shell } = Route.useRouteContext();
  const tenantId = shell.active?.tenantId;
  return tenantId ? <BusinessWizard key={tenantId} tenantId={tenantId} /> : null;
}

function BusinessWizard({ tenantId }: { tenantId: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["wizard", tenantId], queryFn: () => getWizard({ data: { tenantId } }) });
  const [form, setForm] = useState<Form | null>(null);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [published, setPublished] = useState<number | null>(null);
  const data = query.data;

  useEffect(() => {
    if (data && !form) {
      setForm(toForm(data.profile));
      setStep(Math.min(data.step, STEPS - 1));
    }
  }, [data, form]);
  if (query.isError) return <p role="alert">{m.reload}</p>;
  if (!data || !form) return <p className="text-muted-foreground">…</p>;
  const set = (patch: Partial<Form>) => setForm({ ...form, ...patch });
  const profile = { ...toProfile(form, tenantId), industry: data.profile?.industry };
  const incompleteFaq = !stepReady(2, form);
  const missing = [0, 1, 2, 3].find((index) => !stepReady(index, form));

  const go = async (to: number) => {
    if (incompleteFaq) return;
    if(data.partner){setStep(to);setPublished(null);return;}
    setBusy(true);
    try {
      // Every step saves the draft, so the business can stop and come back.
      await saveContextDraft({ data: { profile, note: m.steps[step] } });
      await setWizardStep({ data: { step: to, tenantId } });
      setStep(to);
      setPublished(null);
      await queryClient.invalidateQueries({ queryKey: ["onboarding"] });
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const publish = async () => {
    setBusy(true);
    try {
      await saveContextDraft({ data: { profile, note: m.steps[STEPS - 1] } });
      if(data.partner){setPublished(0);toast.success(m.partnerSent);await queryClient.invalidateQueries();return;}
      const { version } = await publishContext({ data: { tenantId } });
      setPublished(version);
      toast.success(m.review.published(version));
      await queryClient.invalidateQueries();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const planReady = data.plan && ["trial", "active", "comped"].includes(data.plan.status);
  return (
    <section className="mx-auto max-w-3xl space-y-5" data-testid="wizard">
      <div>
        <h1 className="text-xl font-semibold">{m.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{data.partner?m.partnerIntro:m.intro}</p>
      </div>
      <ol className="flex flex-wrap gap-2" aria-label={m.title}>
        {m.steps.map((label, i) => (
          <li key={label}>
            <button
              type="button"
              disabled={busy || incompleteFaq || i > Math.max(step, data.step)}
              onClick={() => (i !== step ? go(i) : undefined)}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs",
                i === step ? "border-primary bg-primary-soft font-medium text-primary" : "border-border text-muted-foreground hover:bg-accent",
              )}
              aria-current={i === step ? "step" : undefined}
            >
              {i < step ? <Check className="size-3" aria-hidden /> : <span className="tabular-nums">{i + 1}</span>}
              {label}
            </button>
          </li>
        ))}
      </ol>

      <Card className="space-y-4 p-5" data-testid={`wizard-step-${step}`}>
        <div>
          <div className="text-xs text-muted-foreground">{m.stepOf(step + 1, STEPS)}</div>
          <h2 className="text-lg font-semibold">{m.steps[step]}</h2>
        </div>

        {step === 0 && (
          <>
            <p className="text-sm text-muted-foreground">{m.profile.lead}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="w-name" label={m.profile.name}>
                <Input id="w-name" className="w-full" value={form.name} onChange={(e) => set({ name: e.target.value })} />
              </Field>
              <Field id="w-phone" label={m.profile.phone} help={m.profile.phoneHelp}>
                <Input id="w-phone" className="w-full" inputMode="tel" value={form.publicPhone} onChange={(e) => set({ publicPhone: e.target.value })} />
              </Field>
              <Field id="w-location" label={m.profile.location} help={m.profile.locationHelp}>
                <Input id="w-location" className="w-full" value={form.location} onChange={(e) => set({ location: e.target.value })} />
              </Field>
              <Field id="w-website" label={m.profile.website} help={m.profile.websiteHelp}>
                <Input id="w-website" className="w-full" inputMode="url" value={form.website} onChange={(e) => set({ website: e.target.value })} />
              </Field>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <p className="text-sm text-muted-foreground">{m.hours.lead}</p>
            <Field id="w-hours" label={m.hours.hours}>
              <Input id="w-hours" className="w-full" placeholder={m.hours.hoursPlaceholder} value={form.publishedHours} onChange={(e) => set({ publishedHours: e.target.value })} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="w-services" label={m.hours.services}>
                <Textarea id="w-services" className="min-h-28 w-full" value={form.services} onChange={(e) => set({ services: e.target.value })} />
              </Field>
              <Field id="w-sectors" label={m.hours.sectors}>
                <Textarea id="w-sectors" className="min-h-28 w-full" placeholder={m.hours.sectorsPlaceholder} value={form.sectors} onChange={(e) => set({ sectors: e.target.value })} />
              </Field>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <p className="text-sm text-muted-foreground">{m.faqs.lead}</p>
            {form.faqs.length === 0 && <p className="text-sm text-muted-foreground">{m.faqs.none}</p>}
            {form.faqs.map((f, i) => (
              <div key={i} className="grid gap-2 rounded-md border border-border p-3 sm:grid-cols-[1fr_2fr_auto]">
                <Input aria-label={m.faqs.question} placeholder={m.faqs.question} value={f.question} onChange={(e) => set({ faqs: form.faqs.map((x, j) => (j === i ? { ...x, question: e.target.value } : x)) })} />
                <Input aria-label={m.faqs.answer} placeholder={m.faqs.answer} value={f.answer} onChange={(e) => set({ faqs: form.faqs.map((x, j) => (j === i ? { ...x, answer: e.target.value } : x)) })} />
                <Button variant="ghost" size="sm" onClick={() => set({ faqs: form.faqs.filter((_, j) => j !== i) })}>
                  {m.faqs.remove}
                </Button>
              </div>
            ))}
            <Button variant="secondary" size="sm" onClick={() => set({ faqs: [...form.faqs, { question: "", answer: "" }] })}>
              {m.faqs.add}
            </Button>
          </>
        )}

        {step === 3 && (
          <>
            <p className="text-sm text-muted-foreground">{m.greeting.lead}</p>
            <AgentStylePicker
              name={form.name}
              services={lines(form.services)}
              greetingDisclosure={form.greetingDisclosure}
              language={form.language}
              englishOnRequest={form.englishOnRequest}
              style={form.style}
              onChange={(patch) => set(patch)}
            />
            <Field id="w-disclosure" label={m.greeting.disclosure}>
              <Textarea
                id="w-disclosure"
                className="min-h-20 w-full"
                placeholder={form.language === "en-US" ? m.greeting.disclosurePlaceholderEnglish : m.greeting.disclosurePlaceholder} value={form.greetingDisclosure} onChange={(e) => set({ greetingDisclosure: e.target.value })} />
            </Field>
            <div className="rounded-md bg-muted p-3 text-sm" data-testid="greeting-preview">
              <div className="mb-1 text-xs text-muted-foreground">{m.greeting.preview}</div>“{greetingText(profile)}”
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <p className="text-sm text-muted-foreground">{m.plan.lead}</p>
            {data.plan && <p className="text-sm font-medium">{m.plan.current(data.plan.name, billingMessages.status[data.plan.status] ?? data.plan.status)}</p>}
            {planReady ? (
              <p className="text-sm text-ok">{m.plan.ready}</p>
            ) : data.canBilling ? (
              <div className="space-y-2">
                <Button asChild>
                  <Link to="/settings/billing">{m.plan.choose}</Link>
                </Button>
                <p className="text-xs text-muted-foreground">{m.plan.later}</p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{m.plan.ownerOnly}</p>
            )}
          </>
        )}

        {step === 5 && (
          <>
            <p className="text-sm text-muted-foreground">{m.review.lead}</p>
            <div className="space-y-1">
              <div className="text-xs text-muted-foreground">{m.review.greeting}</div>
              <p className="rounded-md bg-muted p-3 text-sm">“{greetingText(profile)}”</p>
            </div>
            <div className="space-y-1">
              <div className="text-xs text-muted-foreground">{m.review.instructions}</div>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-3 text-xs" data-testid="instructions-preview">
                {buildInstructions(profile)}
              </pre>
            </div>
            {published !== null && (
              <p className="text-sm font-medium text-ok" role="status">
                {data.partner?m.partnerSent:m.review.published(published)}
              </p>
            )}
            {!data.canPublish && !data.partner && <p className="text-sm text-muted-foreground">{m.review.ownerPublishes}</p>}
          </>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
          {step > 0 && (
            <Button variant="secondary" disabled={busy || incompleteFaq} onClick={() => go(step - 1)}>
              {m.back}
            </Button>
          )}
          {step === 5 && missing !== undefined ? (
            <Button variant="link" disabled={busy} onClick={() => go(missing)}>{m.steps[missing]}</Button>
          ) : !stepReady(step, form) && (
            <span className="text-xs text-muted-foreground" role="status">
              {incompleteFaq ? m.incompleteFaq : step === 1 && hasPendingFacts(form) ? m.pendingFacts : m.required}
            </span>
          )}
          <span className="flex-1" />
          {step < STEPS - 1 ? (
            <Button disabled={busy || !stepReady(step, form)} onClick={() => go(step + 1)} data-testid="wizard-next">
              {data.partner?m.partnerNext:m.next}
            </Button>
          ) : published !== null ? (
            <Button onClick={() => navigate({ to: "/calls" })}>{m.review.done}</Button>
          ) : (
            (data.canPublish || data.partner) && (
              <Button disabled={busy || missing !== undefined} onClick={publish} data-testid="wizard-publish">
                {busy ? m.review.publishing : data.partner?m.partnerSubmit:m.review.publish}
              </Button>
            )
          )}
        </div>
      </Card>
    </section>
  );
}
