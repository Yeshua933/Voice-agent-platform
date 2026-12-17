import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import { listApprovals, reviewRequest } from "../../server/fns";

export const Route = createFileRoute("/_app/console/approvals")({ component: Approvals });

function display(value: unknown): string {
  if (Array.isArray(value)) return value.map(display).join("\n") || "—";
  if (value && typeof value === "object") return Object.values(value).map(display).join(" · ");
  return String(value ?? "—");
}

function Changes({ baseline, proposal }: { baseline: string; proposal: string }) {
  const previous = JSON.parse(baseline);
  const change = JSON.parse(proposal);
  const live = previous.versions?.find((v: { status: string }) => v.status === "published");
  const draft = previous.versions?.find((v: { status: string }) => v.status === "draft");
  const before = live?.profile ?? {};
  const after = change.input ?? change.profile ?? { stage: "Live", numbers: previous.numbers };
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(draft?.profile ?? {}), ...Object.keys(after)]));
  return (
    <div className="space-y-2">
      {change.kind === "publish" && (
        <p>
          Tools after publication: {display(draft?.tools ?? live?.tools)}. Caller questions marked answered: {change.gaps.length}.
        </p>
      )}
      {change.note && <p>{change.note}</p>}
      {draft && <p className="text-warn">Approval replaces the shared draft and publishes immediately.</p>}
      {change.kind === "activate" && <p>Approval allows ordinary calls if the onboarding checks still pass.</p>}
      {change.kind === "create" && <p>Approval assigns the number and sends the customer owner a welcome email.</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              <th>Field</th>
              {change.kind !== "create" && <th>Current</th>}
              {draft && <th>Shared draft</th>}
              <th>Proposed</th>
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k} className="border-t border-border align-top">
                <td className="py-2 pr-3 font-medium capitalize">{k.replace(/([A-Z])/g, " $1")}</td>
                {change.kind !== "create" && <td className="whitespace-pre-wrap break-words p-2">{display(change.profile ? before[k] : previous[k])}</td>}
                {draft && <td className="whitespace-pre-wrap break-words p-2">{display(draft.profile[k])}</td>}
                <td className="whitespace-pre-wrap break-words p-2">{display(after[k])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Approvals() {
  const { shell } = Route.useRouteContext();
  const review = shell.platformPermissions.includes("requests:review");
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["console", "approvals", shell.email, review], queryFn: () => listApprovals(), refetchInterval: 30000 });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function decide(id: string, business: string, approve: boolean) {
    if (!window.confirm(`${approve ? "Approve and apply" : "Reject"} this request for ${business}?`)) return;
    setBusy(true);
    try {
      setMessage(await reviewRequest({ data: { id, approve } }));
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      await client.invalidateQueries();
      setBusy(false);
    }
  }
  return (
    <section className="max-w-4xl space-y-4">
      <h1 className="text-xl font-semibold">{review ? "Approvals" : "My requests"}</h1>
      <p className="text-sm text-muted-foreground">
        {review
          ? "Review partner changes before they take effect. Pending requests appear first."
          : "Submit new pilots from New business, edits from Knowledge and activation from Onboarding. A new submission replaces your pending request of the same kind."}
      </p>
      {message && <p role="status">{message}</p>}
      {query.isError
        ? "Unable to load requests."
        : !query.data
          ? "Loading…"
          : !query.data.length
            ? "No requests yet."
            : query.data.map((r) => (
                <details key={r.id} className="rounded-lg border border-border bg-surface p-4">
                  <summary className="cursor-pointer">
                    <strong>
                      {r.business} · {r.kind === "create" ? "Create pilot" : r.kind === "publish" ? "Publish knowledge" : "Go live"}
                    </strong>{" "}
                    · {r.status}
                    <span className="block text-sm text-muted-foreground">
                      {r.requester} · {new Date(r.requestedAt).toLocaleString()}
                    </span>
                  </summary>
                  <div className="mt-4 space-y-3">
                    <Changes baseline={r.baseline} proposal={r.proposal} />
                    {r.decidedAt && (
                      <p>
                        {r.reviewer} · {new Date(r.decidedAt).toLocaleString()}
                      </p>
                    )}
                    {review && r.status === "pending" && (
                      <div className="flex gap-2">
                        <Button disabled={busy} onClick={() => void decide(r.id, r.business, true)}>
                          Approve and apply
                        </Button>
                        <Button disabled={busy} variant="outline" onClick={() => void decide(r.id, r.business, false)}>
                          Reject
                        </Button>
                      </div>
                    )}
                  </div>
                </details>
              ))}
    </section>
  );
}
