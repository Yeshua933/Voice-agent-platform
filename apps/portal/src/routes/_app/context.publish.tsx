import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { buildInstructions, type BusinessProfile } from "@vap/context";
import { useMemo } from "react";
import { Section, toProfile, useKnowledge, type Version } from "../../components/knowledge/editor";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card, CardHeader, CardTitle } from "../../components/ui/card";
import { approxTokens, diffLines } from "../../lib/diff";
import { cn } from "../../lib/utils";
import { contextMessages as m } from "../../messages/context";
import { restoreContextVersion } from "../../server/fns";

export const Route = createFileRoute("/_app/context/publish")({ component: ReviewAndPublish });

/** What the agent gets, what changes from the live version, and every version so far. */
function ReviewAndPublish() {
  const { form, live, data, canEdit, businessId } = useKnowledge();
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <form.Subscribe selector={(s) => s.values}>
        {(values) => <Preview profile={toProfile(values, businessId)} liveInstructions={live?.instructions ?? ""} />}
      </form.Subscribe>
      <Versions versions={data.versions} canEdit={canEdit && !data.partner} />
    </div>
  );
}

function Preview({ profile, liveInstructions }: { profile: BusinessProfile; liveInstructions: string }) {
  // Built by the same code the agent uses, so this is exactly what the agent would get.
  const instructions = useMemo(() => buildInstructions(profile), [profile]);
  const diff = useMemo(() => diffLines(liveInstructions, instructions), [liveInstructions, instructions]);
  const changed = diff.some((d) => d.kind !== "same");
  return (
    <div className="min-w-0 space-y-4" aria-label={m.preview}>
      <Section title={m.changes}>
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
      </Section>
      <Section
        title={m.preview}
        action={
          <span className="text-xs text-muted-foreground" title={m.tokensHelp} data-testid="tokens">
            {m.tokens(approxTokens(instructions))}
          </span>
        }
      >
        <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-3 font-mono text-xs leading-relaxed" data-testid="preview">
          {instructions}
        </pre>
      </Section>
    </div>
  );
}

function Versions({ versions, canEdit }: { versions: Version[]; canEdit: boolean }) {
  const queryClient = useQueryClient();
  return (
    <Card aria-label={m.versions}>
      <CardHeader>
        <CardTitle>{m.versions}</CardTitle>
      </CardHeader>
      <ol className="max-h-[32rem] divide-y divide-border overflow-y-auto text-sm" data-testid="versions">
        {versions.map((v) => (
          <li key={v.id} className="px-4 py-3">
            <div className="flex items-center justify-between">
              <span className="font-medium">v{v.version}</span>
              <Badge tone={v.status === "published" ? "ok" : v.status === "draft" ? "warn" : "neutral"}>{m.status[v.status]}</Badge>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">{v.status === "published" && v.publishedAt ? m.by(v.publishedBy, v.publishedAt) : m.by(v.createdBy, v.createdAt)}</div>
            {v.note && <div className="mt-1 text-xs">{v.note}</div>}
            {canEdit && v.status === "archived" && (
              <Button
                type="button"
                variant="link"
                size="sm"
                className="mt-1"
                onClick={async () => {
                  await restoreContextVersion({ data: { versionId: v.id } });
                  await queryClient.invalidateQueries({ queryKey: ["context"] });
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
