import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "../../components/ui/dialog";
import { Input, Select, Textarea } from "../../components/ui/input";
import { Switch } from "../../components/ui/switch";
import { toast } from "../../components/ui/toaster";
import { contextMessages } from "../../messages/context";
import { getTemplates, saveTemplate } from "../../server/fns";

/**
 * Answer templates (Knowledge plan K3): common caller questions per type of business and agent
 * language. Businesses add them from Knowledge → Answers and must replace text in [brackets].
 * The console stays in English.
 */
export const Route = createFileRoute("/_app/console/templates")({ component: Templates });

type Row = Awaited<ReturnType<typeof getTemplates>>[number];
type Draft = { id?: string; industry: string; language: "es-MX" | "en-US"; question: string; answer: string; kind: string | null; sort: number; active: boolean };

/** The caller-question kinds topics use (same keys as @vap/db TOPIC_KINDS). */
const TOPIC_KINDS = Object.keys(contextMessages.topics.kinds);

const LANGS = { "es-MX": "Spanish (Mexico)", "en-US": "English (US)" } as const;

function Templates() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["console", "templates"], queryFn: () => getTemplates() });
  const [industry, setIndustry] = useState("pest_control");
  const [language, setLanguage] = useState<"es-MX" | "en-US">("es-MX");
  const [editing, setEditing] = useState<Draft | null>(null);
  const rows = query.data;
  if (!rows) return <p className="text-muted-foreground">…</p>;
  const industries = [...new Set([industry, ...rows.map((r) => r.industry)])].sort();
  const shown = rows.filter((r) => r.industry === industry && r.language === language);
  const save = async (d: Draft) => {
    try {
      await saveTemplate({ data: d });
      toast.success("Saved");
      setEditing(null);
      await queryClient.invalidateQueries({ queryKey: ["console", "templates"] });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  return (
    <section className="max-w-4xl space-y-4" data-testid="templates">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold">Answer templates</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Questions callers often ask each type of business. Businesses see them as suggestions in Knowledge → Answers, in their agent's language. Put what each business must write in [brackets]: publishing is refused until it is replaced.
          </p>
        </div>
        <Button onClick={() => setEditing({ industry, language, question: "", answer: "", kind: null, sort: (shown.at(-1)?.sort ?? 0) + 10, active: true })}>
          <Plus className="size-4" aria-hidden />
          Add template
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Select aria-label="Type of business" value={industry} onChange={(e) => setIndustry(e.target.value)}>
          {industries.map((i) => (
            <option key={i} value={i}>
              {i}
            </option>
          ))}
        </Select>
        <Select aria-label="Language" value={language} onChange={(e) => setLanguage(e.target.value as "es-MX" | "en-US")}>
          {Object.entries(LANGS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Input
          aria-label="New type of business"
          placeholder="New type, e.g. dental"
          className="w-56"
          onKeyDown={(e) => {
            const v = (e.target as HTMLInputElement).value.trim().toLowerCase().replace(/[^a-z0-9_]/g, "_");
            if (e.key === "Enter" && v) setIndustry(v);
          }}
        />
      </div>
      <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
        {shown.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">No templates for this type and language yet.</li>}
        {shown.map((r) => (
          <li key={r.id} className="flex items-start gap-3 p-3 text-sm" data-testid="template-row">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2 font-medium">
                {r.question}
                {r.kind && <Badge tone="info">{r.kind}</Badge>}
                {!r.active && <Badge tone="neutral">Hidden</Badge>}
              </div>
              <p className="text-xs text-muted-foreground">{r.answer}</p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => setEditing(toDraft(r))}>
              Edit
            </Button>
          </li>
        ))}
      </ul>
      <Editor draft={editing} onClose={() => setEditing(null)} onSave={save} />
    </section>
  );
}

const toDraft = (r: Row): Draft => ({ id: r.id, industry: r.industry, language: r.language as Draft["language"], question: r.question, answer: r.answer, kind: r.kind, sort: r.sort, active: r.active });

function Editor({ draft, onClose, onSave }: { draft: Draft | null; onClose: () => void; onSave: (d: Draft) => Promise<void> }) {
  const [d, setD] = useState<Draft | null>(draft);
  const [last, setLast] = useState<Draft | null>(draft);
  if (draft !== last) {
    setLast(draft);
    setD(draft);
  }
  return (
    <Dialog open={draft !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle>{d?.id ? "Edit template" : "Add template"}</DialogTitle>
        <DialogDescription>
          {d?.industry} · {d ? LANGS[d.language] : ""}
        </DialogDescription>
        {d && (
          <div className="space-y-3">
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Question</span>
              <Input className="w-full" value={d.question} onChange={(e) => setD({ ...d, question: e.target.value })} />
            </label>
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Suggested answer</span>
              <Textarea className="w-full" rows={3} value={d.answer} onChange={(e) => setD({ ...d, answer: e.target.value })} />
            </label>
            <div className="flex flex-wrap items-end gap-3">
              <label className="space-y-1.5 text-sm">
                <span className="block font-medium">Covers topic</span>
                <Select value={d.kind ?? ""} onChange={(e) => setD({ ...d, kind: e.target.value || null })}>
                  <option value="">—</option>
                  {TOPIC_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="space-y-1.5 text-sm">
                <span className="block font-medium">Order</span>
                <Input type="number" className="w-24" value={d.sort} onChange={(e) => setD({ ...d, sort: Number(e.target.value) || 0 })} />
              </label>
              <label className="flex items-center gap-2 pb-2 text-sm">
                <Switch checked={d.active} onCheckedChange={(on) => setD({ ...d, active: on })} />
                Shown to businesses
              </label>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!d?.question.trim() || !d?.answer.trim()} onClick={() => d && void onSave(d)}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
