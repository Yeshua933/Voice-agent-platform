import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Badge } from "../../components/ui/badge";
import { Card } from "../../components/ui/card";
import { Select } from "../../components/ui/input";
import { cn } from "../../lib/utils";
import { getOutbox } from "../../server/fns";

/**
 * Developer → Outbox (billing plan B8): every email the platform would send. No email provider is
 * set until gate G4, so nothing leaves the platform; this is where to read what would have gone.
 */
export const Route = createFileRoute("/_app/console/outbox")({
  component: Outbox,
});

const TEMPLATES = ["invite", "sign_in_link", "welcome", "trial_ending", "usage_80", "usage_100", "extra_80", "extra_limit", "usage_held", "price_change", "payment_failed", "suspended", "reactivated", "receipt", "cost_alert"];
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

function Outbox() {
  const [template, setTemplate] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const query = useQuery({ queryKey: ["console", "outbox", template], queryFn: () => getOutbox({ data: { template: template || undefined } }), refetchInterval: 15_000 });
  const rows = query.data ?? [];
  const open = rows.find((r) => r.id === selected) ?? rows[0];
  return (
    <section className="space-y-4" data-testid="outbox">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold">Outbox</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Every email the platform would send, in the recipient's language. No email provider is set yet (gate G4), so nothing is sent: emails stay here for 30 days. Sign-in links are never shown.
          </p>
        </div>
        <Select aria-label="Template" value={template} onChange={(e) => setTemplate(e.target.value)}>
          <option value="">All emails</option>
          {TEMPLATES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </Select>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No emails yet.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <ul className="max-h-[70vh] divide-y divide-border overflow-y-auto rounded-lg border border-border bg-surface" data-testid="outbox-list">
            {rows.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setSelected(r.id)}
                  className={cn("w-full space-y-0.5 px-3 py-2 text-left text-sm hover:bg-accent", open?.id === r.id && "bg-primary-soft")}
                  data-template={r.template}
                >
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate font-medium">{r.subject}</span>
                    <Badge tone="neutral">{r.locale}</Badge>
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    {r.to} · {r.template} · {when(r.createdAt)}
                  </div>
                </button>
              </li>
            ))}
          </ul>
          {open && (
            <Card className="space-y-2 p-4" data-testid="outbox-email">
              <div className="text-xs text-muted-foreground">
                To {open.to} · {open.template} · {open.locale} · {open.status === "outbox" ? "kept, not sent" : open.status}
              </div>
              {/* The email exactly as rendered, sandboxed: no scripts, no links followed from here. */}
              <iframe title={open.subject} srcDoc={open.html} sandbox="" className="h-[60vh] w-full rounded-md border border-border bg-white" />
            </Card>
          )}
        </div>
      )}
    </section>
  );
}
