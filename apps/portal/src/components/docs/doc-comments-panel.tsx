// Threaded comments and questions panel for `/console/docs` documents.
// Threads are keyed by canonical doc key so English and Spanish versions share one discussion.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, HelpCircle, MessageSquare, RotateCcw, Send, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { ROLE_LABELS, type PlatformRole } from "../../lib/access";
import { canonicalDocKey, extractDocHeadings } from "../../lib/doc-keys";
import { fmt } from "../../lib/i18n";
import { cn } from "../../lib/utils";
import { docsMessages as m } from "../../messages/docs";
import type { DocCommentKind, DocCommentStatus, DocCommentThread } from "../../server/doc-comments";
import {
  createDocCommentFn,
  deleteDocCommentFn,
  getDocComments,
  replyToDocCommentFn,
  setDocCommentStatusFn,
} from "../../server/fns";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { toast } from "../ui/toaster";

type StatusTab = "open" | "resolved" | "all";

export function DocCommentsPanel({
  docId,
  markdown,
  viewerEmail,
  viewerRole,
  onCountsChanged,
}: {
  docId: string;
  markdown: string;
  viewerEmail?: string;
  viewerRole?: PlatformRole;
  onCountsChanged?: () => void;
}) {
  const docKey = canonicalDocKey(docId);
  const queryClient = useQueryClient();
  const [statusTab, setStatusTab] = useState<StatusTab>("open");
  const [kind, setKind] = useState<DocCommentKind>("question");
  const [sectionRef, setSectionRef] = useState("");
  const [body, setBody] = useState("");
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [resolveOpenId, setResolveOpenId] = useState<string | null>(null);
  const [resolutionDraft, setResolutionDraft] = useState("");

  const headings = useMemo(() => extractDocHeadings(markdown), [markdown]);

  const commentsQuery = useQuery({
    queryKey: ["doc-comments", docKey],
    queryFn: () => getDocComments({ data: { docId } }),
    staleTime: 30_000,
  });

  const threads = commentsQuery.data?.threads ?? [];
  const effectiveEmail = viewerEmail ?? commentsQuery.data?.viewer.email;
  const effectiveRole = viewerRole ?? commentsQuery.data?.viewer.role;

  const counts = useMemo(() => {
    let open = 0;
    let openQuestions = 0;
    let resolved = 0;
    for (const t of threads) {
      if (t.status === "open") {
        open += 1;
        if (t.kind === "question") openQuestions += 1;
      } else {
        resolved += 1;
      }
    }
    return { open, openQuestions, resolved, all: threads.length };
  }, [threads]);

  const visibleThreads = useMemo(() => {
    if (statusTab === "all") return threads;
    return threads.filter((t) => t.status === statusTab);
  }, [threads, statusTab]);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["doc-comments", docKey] });
    onCountsChanged?.();
  };

  const createMut = useMutation({
    mutationFn: () =>
      createDocCommentFn({
        data: {
          docId,
          kind,
          sectionRef: sectionRef || null,
          body,
        },
      }),
    onSuccess: () => {
      setBody("");
      setSectionRef("");
      setStatusTab("open");
      toast.success(m.comments.posted);
      refresh();
    },
    onError: () => toast.error(m.comments.saveFailed),
  });

  const replyMut = useMutation({
    mutationFn: (vars: { commentId: string; body: string }) => replyToDocCommentFn({ data: vars }),
    onSuccess: () => {
      setReplyOpenId(null);
      setReplyDraft("");
      toast.success(m.comments.replyAdded);
      refresh();
    },
    onError: () => toast.error(m.comments.saveFailed),
  });

  const statusMut = useMutation({
    mutationFn: (vars: { commentId: string; status: DocCommentStatus; resolutionNote?: string | null }) =>
      setDocCommentStatusFn({ data: vars }),
    onSuccess: (_res, vars) => {
      setResolveOpenId(null);
      setResolutionDraft("");
      toast.success(vars.status === "resolved" ? m.comments.resolvedToast : m.comments.reopenedToast);
      refresh();
    },
    onError: () => toast.error(m.comments.saveFailed),
  });

  const deleteMut = useMutation({
    mutationFn: (commentId: string) => deleteDocCommentFn({ data: { commentId } }),
    onSuccess: () => {
      toast.success(m.comments.deletedToast);
      refresh();
    },
    onError: () => toast.error(m.comments.saveFailed),
  });

  const submitNew = () => {
    if (!body.trim() || createMut.isPending) return;
    createMut.mutate();
  };

  return (
    <section
      id="doc-comments"
      className="mt-6 space-y-4 border-t border-border pt-5 print:hidden"
      data-testid="doc-comments-panel"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-foreground">{m.comments.heading}</h2>
            {counts.open > 0 && (
              <span
                className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400"
                data-testid="doc-comments-open-badge"
              >
                {m.comments.openBadge(counts.open)}
              </span>
            )}
            {counts.openQuestions > 0 && (
              <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                {m.comments.openQuestionsBadge(counts.openQuestions)}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{m.comments.subtitle}</p>
        </div>

        <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5 text-xs font-medium" role="group">
          {(["open", "resolved", "all"] as const).map((tab) => {
            const active = statusTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusTab(tab)}
                className={cn(
                  "rounded px-2 py-1 transition-colors",
                  active ? "bg-surface text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                )}
                aria-pressed={active}
                data-testid={`doc-comments-tab-${tab}`}
              >
                {m.comments.tabs[tab]} <span className="text-[10px] opacity-70">({counts[tab]})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Composer */}
      <div className="space-y-2.5 rounded-lg border border-border bg-muted/25 p-3" data-testid="doc-comment-composer">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-md border border-border bg-surface p-0.5 text-xs font-medium" role="group">
            <button
              type="button"
              onClick={() => setKind("question")}
              className={cn(
                "inline-flex items-center gap-1 rounded px-2.5 py-1 transition-colors",
                kind === "question"
                  ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                  : "text-muted-foreground hover:text-foreground",
              )}
              aria-pressed={kind === "question"}
              data-testid="doc-comment-kind-question"
            >
              <HelpCircle className="size-3.5" aria-hidden />
              {m.comments.kinds.question}
            </button>
            <button
              type="button"
              onClick={() => setKind("comment")}
              className={cn(
                "inline-flex items-center gap-1 rounded px-2.5 py-1 transition-colors",
                kind === "comment"
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:text-foreground",
              )}
              aria-pressed={kind === "comment"}
              data-testid="doc-comment-kind-comment"
            >
              <MessageSquare className="size-3.5" aria-hidden />
              {m.comments.kinds.comment}
            </button>
          </div>

          {headings.length > 0 && (
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="hidden sm:inline">{m.comments.sectionLabel}:</span>
              <select
                value={sectionRef}
                onChange={(e) => setSectionRef(e.target.value)}
                className="max-w-[16rem] rounded-md border border-border bg-surface px-2 py-1 text-xs text-foreground"
                aria-label={m.comments.sectionLabel}
                data-testid="doc-comment-section"
              >
                <option value="">{m.comments.sectionGeneral}</option>
                {headings.map((h) => (
                  <option key={h} value={h}>
                    § {h}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              submitNew();
            }
          }}
          rows={2}
          maxLength={2000}
          placeholder={kind === "question" ? m.comments.placeholderQuestion : m.comments.placeholderComment}
          className="w-full resize-y rounded-md border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
          data-testid="doc-comment-input"
        />

        <div className="flex justify-end">
          <Button
            type="button"
            size="sm"
            onClick={submitNew}
            disabled={!body.trim() || createMut.isPending}
            data-testid="doc-comment-submit"
          >
            <Send className="mr-1.5 size-3.5" aria-hidden />
            {createMut.isPending
              ? m.comments.posting
              : kind === "question"
                ? m.comments.postQuestion
                : m.comments.postComment}
          </Button>
        </div>
      </div>

      {/* Thread list */}
      {commentsQuery.isLoading ? (
        <p className="text-xs text-muted-foreground">{m.comments.loading}</p>
      ) : visibleThreads.length === 0 ? (
        <p className="rounded-md border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground" data-testid="doc-comments-empty">
          {statusTab === "open"
            ? m.comments.emptyOpen
            : statusTab === "resolved"
              ? m.comments.emptyResolved
              : m.comments.emptyAll}
        </p>
      ) : (
        <div className="space-y-3">
          {visibleThreads.map((thread) => (
            <CommentThreadCard
              key={thread.id}
              thread={thread}
              canDelete={
                Boolean(effectiveRole === "platform_owner") ||
                Boolean(effectiveEmail && thread.authorEmail === effectiveEmail.toLowerCase())
              }
              replyOpen={replyOpenId === thread.id}
              replyDraft={replyOpenId === thread.id ? replyDraft : ""}
              onToggleReply={() => {
                setResolveOpenId(null);
                setReplyOpenId((prev) => (prev === thread.id ? null : thread.id));
                setReplyDraft("");
              }}
              onReplyDraftChange={setReplyDraft}
              onSendReply={() => {
                if (!replyDraft.trim() || replyMut.isPending) return;
                replyMut.mutate({ commentId: thread.id, body: replyDraft });
              }}
              replyPending={replyMut.isPending}
              resolveOpen={resolveOpenId === thread.id}
              resolutionDraft={resolveOpenId === thread.id ? resolutionDraft : ""}
              onToggleResolve={() => {
                setReplyOpenId(null);
                setResolveOpenId((prev) => (prev === thread.id ? null : thread.id));
                setResolutionDraft("");
              }}
              onResolutionDraftChange={setResolutionDraft}
              onConfirmResolve={() => {
                if (statusMut.isPending) return;
                statusMut.mutate({
                  commentId: thread.id,
                  status: "resolved",
                  resolutionNote: resolutionDraft || null,
                });
              }}
              onReopen={() => {
                if (statusMut.isPending) return;
                statusMut.mutate({ commentId: thread.id, status: "open" });
              }}
              statusPending={statusMut.isPending}
              onDelete={() => {
                if (deleteMut.isPending) return;
                deleteMut.mutate(thread.id);
              }}
              deletePending={deleteMut.isPending}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function CommentThreadCard({
  thread,
  canDelete,
  replyOpen,
  replyDraft,
  onToggleReply,
  onReplyDraftChange,
  onSendReply,
  replyPending,
  resolveOpen,
  resolutionDraft,
  onToggleResolve,
  onResolutionDraftChange,
  onConfirmResolve,
  onReopen,
  statusPending,
  onDelete,
  deletePending,
}: {
  thread: DocCommentThread;
  canDelete: boolean;
  replyOpen: boolean;
  replyDraft: string;
  onToggleReply: () => void;
  onReplyDraftChange: (v: string) => void;
  onSendReply: () => void;
  replyPending: boolean;
  resolveOpen: boolean;
  resolutionDraft: string;
  onToggleResolve: () => void;
  onResolutionDraftChange: (v: string) => void;
  onConfirmResolve: () => void;
  onReopen: () => void;
  statusPending: boolean;
  onDelete: () => void;
  deletePending: boolean;
}) {
  const isQuestion = thread.kind === "question";
  const isResolved = thread.status === "resolved";
  const sourceLang = thread.sourceDocId.toLowerCase().endsWith(".es.md") ? "ES" : "EN";
  const roleLabel = ROLE_LABELS[thread.authorRole as PlatformRole] ?? thread.authorRole;

  return (
    <article
      className={cn(
        "space-y-2.5 rounded-lg border p-3.5 transition-colors",
        isResolved ? "border-border bg-muted/20" : "border-border bg-surface",
      )}
      data-testid={`doc-comment-thread-${thread.id}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
              isQuestion
                ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                : "bg-primary/10 text-primary",
            )}
          >
            {isQuestion ? <HelpCircle className="size-3" aria-hidden /> : <MessageSquare className="size-3" aria-hidden />}
            {m.comments.kinds[thread.kind]}
          </span>
          {isResolved && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="size-3" aria-hidden />
              {m.comments.resolvedBadge}
            </span>
          )}
          {thread.sectionRef && (
            <span className="rounded-full border border-border bg-muted/50 px-2 py-0.5 text-[11px] text-muted-foreground">
              § {thread.sectionRef}
            </span>
          )}
          <span className="rounded border border-border bg-muted/40 px-1 py-0.5 text-[10px] font-medium text-muted-foreground">
            {sourceLang}
          </span>
          <span className="font-medium text-foreground">{thread.authorName}</span>
          <span className="text-muted-foreground">({roleLabel})</span>
          <span className="text-muted-foreground">· {fmt.dateTime(thread.createdAt, { dateStyle: "short" })}</span>
        </div>

        <div className="flex items-center gap-1">
          <Button type="button" size="sm" variant="ghost" onClick={onToggleReply} data-testid="doc-comment-reply-btn">
            <MessageSquare className="mr-1 size-3.5" aria-hidden />
            {m.comments.replyAction}
          </Button>
          {isResolved ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onReopen}
              disabled={statusPending}
              data-testid="doc-comment-reopen-btn"
            >
              <RotateCcw className="mr-1 size-3.5" aria-hidden />
              {m.comments.reopenAction}
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={onToggleResolve}
              disabled={statusPending}
              data-testid="doc-comment-resolve-btn"
            >
              <CheckCircle2 className="mr-1 size-3.5" aria-hidden />
              {m.comments.resolveAction}
            </Button>
          )}
          {canDelete && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onDelete}
              disabled={deletePending}
              aria-label={m.comments.deleteAction}
              data-testid="doc-comment-delete-btn"
            >
              <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" aria-hidden />
            </Button>
          )}
        </div>
      </div>

      <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">{thread.body}</p>

      {isResolved && (thread.resolvedBy || thread.resolutionNote) && (
        <div
          className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-900 dark:text-emerald-200"
          data-testid="doc-comment-resolution"
        >
          <div className="font-medium">
            {thread.resolvedBy ? m.comments.resolvedBy(thread.resolvedBy) : m.comments.resolvedBadge}
            {thread.resolvedAt ? ` · ${fmt.dateTime(thread.resolvedAt, { dateStyle: "short" })}` : ""}
          </div>
          {thread.resolutionNote && <p className="mt-1 whitespace-pre-wrap">{thread.resolutionNote}</p>}
        </div>
      )}

      {thread.replies.length > 0 && (
        <div className="space-y-2 border-l-2 border-border pl-3">
          {thread.replies.map((reply) => {
            const replyRole = ROLE_LABELS[reply.authorRole as PlatformRole] ?? reply.authorRole;
            return (
              <div key={reply.id} className="space-y-0.5 text-sm">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-medium text-foreground">{reply.authorName}</span>
                  <span className="text-muted-foreground">({replyRole})</span>
                  <span className="text-muted-foreground">· {fmt.dateTime(reply.createdAt, { dateStyle: "short" })}</span>
                </div>
                <p className="whitespace-pre-wrap text-foreground/90">{reply.body}</p>
              </div>
            );
          })}
        </div>
      )}

      {resolveOpen && !isResolved && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/5 p-2.5">
          <Input
            value={resolutionDraft}
            onChange={(e) => onResolutionDraftChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onConfirmResolve();
              }
            }}
            placeholder={m.comments.resolvePlaceholder}
            className="min-w-[14rem] flex-1 bg-surface text-xs"
            data-testid="doc-comment-resolution-input"
          />
          <Button type="button" size="sm" onClick={onConfirmResolve} disabled={statusPending} data-testid="doc-comment-resolve-confirm">
            <CheckCircle2 className="mr-1 size-3.5" aria-hidden />
            {m.comments.resolveConfirm}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onToggleResolve}>
            {m.comments.cancel}
          </Button>
        </div>
      )}

      {replyOpen && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/30 p-2.5">
          <Input
            value={replyDraft}
            onChange={(e) => onReplyDraftChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onSendReply();
              }
            }}
            placeholder={m.comments.replyPlaceholder}
            className="min-w-[14rem] flex-1 bg-surface text-xs"
            data-testid="doc-comment-reply-input"
          />
          <Button type="button" size="sm" onClick={onSendReply} disabled={!replyDraft.trim() || replyPending} data-testid="doc-comment-reply-send">
            <Send className="mr-1 size-3.5" aria-hidden />
            {m.comments.replySend}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onToggleReply}>
            {m.comments.cancel}
          </Button>
        </div>
      )}
    </article>
  );
}
