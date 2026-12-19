// Mobile-first threaded comments and questions panel for `/console/docs` documents.
// Threads are keyed by canonical doc key so English and Spanish versions share one discussion.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { DocHeadingAnchor } from "@vap/docs-portal";
import {
  ArrowUpRight,
  CheckCircle2,
  CornerDownRight,
  HelpCircle,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { PlatformRole } from "../../lib/access";
import { canonicalDocKey, extractDocHeadings } from "../../lib/doc-keys";
import { fmt } from "../../lib/i18n";
import { cn } from "../../lib/utils";
import { docsMessages as m } from "../../messages/docs";
import { layoutMessages } from "../../messages/layout";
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
type KindFilter = "all" | DocCommentKind;

function authorInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function avatarToneClass(role: string): string {
  if (role === "platform_owner") return "bg-primary/15 text-primary ring-1 ring-primary/25";
  if (role === "partner") return "bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-500/25 dark:text-emerald-300";
  return "bg-muted text-muted-foreground ring-1 ring-border";
}

function localizedRoleLabel(role: string): string {
  return layoutMessages.roles[role] ?? role;
}

function formatRelativeTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return fmt.dateTime(iso, { dateStyle: "short" });
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return m.comments.justNow;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return m.comments.minsAgo(mins);
  const hours = Math.floor(mins / 60);
  if (hours < 24) return m.comments.hoursAgo(hours);
  const days = Math.floor(hours / 24);
  if (days < 7) return m.comments.daysAgo(days);
  return fmt.dateTime(iso, { dateStyle: "short" });
}

export function DocCommentsPanel({
  docId,
  markdown,
  headings: headingAnchors,
  viewerEmail,
  viewerRole,
  onCountsChanged,
}: {
  docId: string;
  markdown: string;
  headings?: readonly DocHeadingAnchor[];
  viewerEmail?: string;
  viewerRole?: PlatformRole;
  onCountsChanged?: () => void;
}) {
  const docKey = canonicalDocKey(docId);
  const queryClient = useQueryClient();
  const [statusTab, setStatusTab] = useState<StatusTab>("open");
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [kind, setKind] = useState<DocCommentKind>("question");
  const [sectionRef, setSectionRef] = useState("");
  const [body, setBody] = useState("");
  const [composerExpanded, setComposerExpanded] = useState(false);
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [resolveOpenId, setResolveOpenId] = useState<string | null>(null);
  const [resolutionDraft, setResolutionDraft] = useState("");
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);

  const headings = useMemo(
    () => (headingAnchors && headingAnchors.length > 0 ? headingAnchors.map((h) => h.text) : extractDocHeadings(markdown)),
    [headingAnchors, markdown],
  );

  // Map normalized heading text -> anchor ID so `§ Section` chips can jump right to the section in the doc.
  const headingIdByText = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of headingAnchors ?? []) {
      map.set(h.text.trim().toLowerCase(), h.id);
    }
    return map;
  }, [headingAnchors]);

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

  const statusThreads = useMemo(() => {
    if (statusTab === "all") return threads;
    return threads.filter((t) => t.status === statusTab);
  }, [threads, statusTab]);

  const hasBothKindsInTab = useMemo(() => {
    const hasQ = statusThreads.some((t) => t.kind === "question");
    const hasC = statusThreads.some((t) => t.kind === "comment");
    return hasQ && hasC;
  }, [statusThreads]);

  const visibleThreads = useMemo(() => {
    if (kindFilter === "all") return statusThreads;
    return statusThreads.filter((t) => t.kind === kindFilter);
  }, [statusThreads, kindFilter]);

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
      setComposerExpanded(false);
      setStatusTab("open");
      setKindFilter("all");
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
      setDeleteConfirmId(null);
      toast.success(m.comments.deletedToast);
      refresh();
    },
    onError: () => toast.error(m.comments.saveFailed),
  });

  const submitNew = () => {
    if (!body.trim() || createMut.isPending) return;
    createMut.mutate();
  };

  const jumpToSection = (sectionText: string) => {
    const id = headingIdByText.get(sectionText.trim().toLowerCase());
    if (!id) return;
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const isExpanded = composerExpanded || body.trim().length > 0 || Boolean(sectionRef);

  return (
    <section
      id="doc-comments"
      className="mt-8 space-y-4 border-t border-border pt-6 print:hidden"
      data-testid="doc-comments-panel"
    >
      {/* Header + status segmented tabs */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight text-foreground">{m.comments.heading}</h2>
            {counts.open > 0 && (
              <span
                className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300"
                data-testid="doc-comments-open-badge"
              >
                {m.comments.openBadge(counts.open)}
              </span>
            )}
            {counts.openQuestions > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                <HelpCircle className="size-3" aria-hidden />
                {m.comments.openQuestionsBadge(counts.openQuestions)}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{m.comments.subtitle}</p>
        </div>

        <div
          className="inline-grid w-full grid-cols-3 rounded-lg border border-border bg-muted/40 p-0.5 text-xs font-medium sm:w-auto sm:inline-flex"
          role="group"
        >
          {(["open", "resolved", "all"] as const).map((tab) => {
            const active = statusTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setStatusTab(tab);
                  setKindFilter("all");
                }}
                className={cn(
                  "rounded-md px-2.5 py-1.5 text-center transition-all",
                  active ? "bg-surface text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                )}
                aria-pressed={active}
                data-testid={`doc-comments-tab-${tab}`}
              >
                {m.comments.tabs[tab]}{" "}
                <span className={cn("ml-0.5 text-[10px] tabular-nums", active ? "opacity-80" : "opacity-60")}>
                  {counts[tab]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Progressive, mobile-friendly composer */}
      <div
        className={cn(
          "rounded-xl border bg-surface transition-all",
          isExpanded
            ? "border-primary/40 shadow-xs ring-2 ring-primary/10"
            : "border-border hover:border-border/90",
        )}
        data-testid="doc-comment-composer"
      >
        <div className="p-3">
          {/* Kind pills + optional section selector */}
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-border bg-muted/35 p-0.5 text-xs font-medium" role="group">
              <button
                type="button"
                onClick={() => {
                  setKind("question");
                  setComposerExpanded(true);
                  composerInputRef.current?.focus();
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 transition-all",
                  kind === "question"
                    ? "bg-amber-500/15 text-amber-800 shadow-2xs dark:text-amber-300"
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
                onClick={() => {
                  setKind("comment");
                  setComposerExpanded(true);
                  composerInputRef.current?.focus();
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 transition-all",
                  kind === "comment"
                    ? "bg-primary/15 text-primary shadow-2xs"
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
              <select
                value={sectionRef}
                onChange={(e) => {
                  setSectionRef(e.target.value);
                  setComposerExpanded(true);
                }}
                className="w-full max-w-full rounded-lg border border-border bg-muted/25 px-2.5 py-1.5 text-xs text-foreground transition-colors hover:bg-muted/45 focus:border-primary/50 focus:outline-none sm:w-auto sm:max-w-[16rem]"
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
            )}
          </div>

          <textarea
            ref={composerInputRef}
            value={body}
            onFocus={() => setComposerExpanded(true)}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                submitNew();
              } else if (e.key === "Escape" && !body.trim()) {
                setComposerExpanded(false);
                e.currentTarget.blur();
              }
            }}
            rows={isExpanded ? 3 : 1}
            maxLength={2000}
            placeholder={kind === "question" ? m.comments.placeholderQuestion : m.comments.placeholderComment}
            className="w-full resize-y rounded-lg border border-border/80 bg-muted/20 px-3 py-2 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground transition-colors focus:border-primary/50 focus:bg-surface focus:outline-none"
            data-testid="doc-comment-input"
          />

          {isExpanded && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                <span className="hidden sm:inline">{m.comments.shortcutHint}</span>
                {body.length > 1500 && (
                  <span className={cn("tabular-nums", body.length >= 1950 && "font-medium text-amber-600")}>
                    {body.length}/2000
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {!body.trim() && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setComposerExpanded(false);
                      setSectionRef("");
                    }}
                  >
                    {m.comments.cancel}
                  </Button>
                )}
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
          )}
        </div>
      </div>

      {/* Optional kind sub-filter pills when both Questions & Comments exist in the current tab */}
      {hasBothKindsInTab && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs" data-testid="doc-comments-kind-filter">
          {(
            [
              { id: "all", label: m.comments.filterAllKinds },
              { id: "question", label: m.comments.filterQuestions },
              { id: "comment", label: m.comments.filterComments },
            ] as const
          ).map((opt) => {
            const active = kindFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setKindFilter(opt.id)}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-surface text-muted-foreground hover:text-foreground",
                )}
                aria-pressed={active}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Thread list / loading skeleton / smart empty state */}
      {commentsQuery.isLoading ? (
        <div className="space-y-3" aria-label={m.comments.loading}>
          {[0, 1].map((idx) => (
            <div key={idx} className="animate-pulse space-y-2.5 rounded-xl border border-border bg-surface p-4">
              <div className="flex items-center gap-2.5">
                <div className="size-7 rounded-full bg-muted" />
                <div className="h-3 w-36 rounded bg-muted" />
              </div>
              <div className="h-3.5 w-4/5 rounded bg-muted" />
              <div className="h-3.5 w-2/3 rounded bg-muted" />
            </div>
          ))}
        </div>
      ) : visibleThreads.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/15 px-4 py-6 text-center"
          data-testid="doc-comments-empty"
        >
          {statusTab === "open" && counts.resolved > 0 ? (
            <>
              <Sparkles className="size-5 text-emerald-600 dark:text-emerald-400" aria-hidden />
              <p className="text-xs font-medium text-foreground">{m.comments.emptyOpen}</p>
              <button
                type="button"
                onClick={() => setStatusTab("resolved")}
                className="text-xs font-medium text-primary hover:underline"
              >
                {m.comments.allCaughtUp(counts.resolved)}
              </button>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">
              {statusTab === "open"
                ? m.comments.emptyOpen
                : statusTab === "resolved"
                  ? m.comments.emptyResolved
                  : m.comments.emptyAll}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleThreads.map((thread) => {
            const canJumpToSection = Boolean(
              thread.sectionRef && headingIdByText.has(thread.sectionRef.trim().toLowerCase()),
            );
            return (
              <CommentThreadCard
                key={thread.id}
                thread={thread}
                canJumpToSection={canJumpToSection}
                onJumpToSection={() => {
                  if (thread.sectionRef) jumpToSection(thread.sectionRef);
                }}
                canDelete={
                  Boolean(effectiveRole === "platform_owner") ||
                  Boolean(effectiveEmail && thread.authorEmail === effectiveEmail.toLowerCase())
                }
                replyOpen={replyOpenId === thread.id}
                replyDraft={replyOpenId === thread.id ? replyDraft : ""}
                onToggleReply={() => {
                  setResolveOpenId(null);
                  setDeleteConfirmId(null);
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
                  setDeleteConfirmId(null);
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
                deleteConfirmOpen={deleteConfirmId === thread.id}
                onRequestDelete={() => {
                  setReplyOpenId(null);
                  setResolveOpenId(null);
                  setDeleteConfirmId((prev) => (prev === thread.id ? null : thread.id));
                }}
                onConfirmDelete={() => {
                  if (deleteMut.isPending) return;
                  deleteMut.mutate(thread.id);
                }}
                deletePending={deleteMut.isPending}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}

function CommentThreadCard({
  thread,
  canJumpToSection,
  onJumpToSection,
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
  deleteConfirmOpen,
  onRequestDelete,
  onConfirmDelete,
  deletePending,
}: {
  thread: DocCommentThread;
  canJumpToSection: boolean;
  onJumpToSection: () => void;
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
  deleteConfirmOpen: boolean;
  onRequestDelete: () => void;
  onConfirmDelete: () => void;
  deletePending: boolean;
}) {
  const isQuestion = thread.kind === "question";
  const isResolved = thread.status === "resolved";
  const sourceLang = thread.sourceDocId.toLowerCase().endsWith(".es.md") ? "ES" : "EN";
  const roleLabel = localizedRoleLabel(thread.authorRole);
  const fullTimestamp = fmt.dateTime(thread.createdAt, { dateStyle: "medium" });

  return (
    <article
      className={cn(
        "overflow-hidden rounded-xl border border-l-[3px] transition-colors",
        isResolved
          ? "border-border border-l-emerald-500/70 bg-muted/15"
          : isQuestion
            ? "border-border border-l-amber-500 bg-surface shadow-2xs"
            : "border-border border-l-primary/70 bg-surface shadow-2xs",
      )}
      data-testid={`doc-comment-thread-${thread.id}`}
    >
      <div className="space-y-3 p-3.5 sm:p-4">
        {/* Clean 2-side author + kind/status header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                avatarToneClass(thread.authorRole),
              )}
              aria-hidden
            >
              {authorInitials(thread.authorName)}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
                <span className="truncate font-semibold text-foreground">{thread.authorName}</span>
                <span className="rounded bg-muted px-1.5 py-0.25 text-[10px] font-medium text-muted-foreground">
                  {roleLabel}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                <time dateTime={thread.createdAt} title={fullTimestamp}>
                  {formatRelativeTime(thread.createdAt)}
                </time>
                <span>·</span>
                <span className="font-mono text-[10px] uppercase">{sourceLang}</span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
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
          </div>
        </div>

        {/* Optional clickable section reference pill */}
        {thread.sectionRef && (
          <div>
            {canJumpToSection ? (
              <button
                type="button"
                onClick={onJumpToSection}
                title={m.comments.jumpToSection}
                className="inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-muted/45 px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                data-testid="doc-comment-section-jump"
              >
                <span className="truncate">§ {thread.sectionRef}</span>
                <ArrowUpRight className="size-3 shrink-0 opacity-70" aria-hidden />
              </button>
            ) : (
              <span className="inline-flex max-w-full items-center rounded-md border border-border bg-muted/40 px-2 py-0.5 text-[11px] text-muted-foreground">
                <span className="truncate">§ {thread.sectionRef}</span>
              </span>
            )}
          </div>
        )}

        {/* Main comment body */}
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">{thread.body}</p>

        {/* Resolution summary callout */}
        {isResolved && (thread.resolvedBy || thread.resolutionNote) && (
          <div
            className="flex items-start gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-900 dark:text-emerald-200"
            data-testid="doc-comment-resolution"
          >
            <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
            <div className="min-w-0 flex-1">
              <div className="font-medium">
                {thread.resolvedBy ? m.comments.resolvedBy(thread.resolvedBy) : m.comments.resolvedBadge}
                {thread.resolvedAt ? ` · ${formatRelativeTime(thread.resolvedAt)}` : ""}
              </div>
              {thread.resolutionNote && <p className="mt-0.5 whitespace-pre-wrap opacity-90">{thread.resolutionNote}</p>}
            </div>
          </div>
        )}

        {/* Nested replies timeline */}
        {thread.replies.length > 0 && (
          <div className="space-y-2.5 border-l-2 border-border/80 pl-3.5">
            {thread.replies.map((reply) => {
              const replyRole = localizedRoleLabel(reply.authorRole);
              const replyFullTime = fmt.dateTime(reply.createdAt, { dateStyle: "medium" });
              return (
                <div key={reply.id} className="space-y-1">
                  <div className="flex items-center gap-2">
                    <div
                      className={cn(
                        "flex size-5 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold",
                        avatarToneClass(reply.authorRole),
                      )}
                      aria-hidden
                    >
                      {authorInitials(reply.authorName)}
                    </div>
                    <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs">
                      <span className="font-medium text-foreground">{reply.authorName}</span>
                      <span className="rounded bg-muted px-1 py-0.25 text-[10px] text-muted-foreground">{replyRole}</span>
                      <time
                        dateTime={reply.createdAt}
                        title={replyFullTime}
                        className="text-[11px] text-muted-foreground"
                      >
                        · {formatRelativeTime(reply.createdAt)}
                      </time>
                    </div>
                  </div>
                  <p className="pl-7 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{reply.body}</p>
                </div>
              );
            })}
          </div>
        )}

        {/* Inline resolve with optional resolution note */}
        {resolveOpen && !isResolved && (
          <div className="space-y-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-2.5">
            <Input
              autoFocus
              value={resolutionDraft}
              onChange={(e) => onResolutionDraftChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  onConfirmResolve();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  onToggleResolve();
                }
              }}
              placeholder={m.comments.resolvePlaceholder}
              className="w-full bg-surface text-xs"
              data-testid="doc-comment-resolution-input"
            />
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              <Button type="button" size="sm" variant="ghost" onClick={onToggleResolve}>
                {m.comments.cancel}
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={onConfirmResolve}
                disabled={statusPending}
                data-testid="doc-comment-resolve-confirm"
              >
                <CheckCircle2 className="mr-1 size-3.5" aria-hidden />
                {m.comments.resolveConfirm}
              </Button>
            </div>
          </div>
        )}

        {/* Inline multi-line reply box */}
        {replyOpen && (
          <div className="space-y-2 rounded-lg border border-border bg-muted/25 p-2.5">
            <textarea
              autoFocus
              rows={2}
              maxLength={2000}
              value={replyDraft}
              onChange={(e) => onReplyDraftChange(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  onSendReply();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  onToggleReply();
                }
              }}
              placeholder={m.comments.replyPlaceholder}
              className="w-full resize-y rounded-md border border-border bg-surface px-2.5 py-1.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary/50 focus:outline-none"
              data-testid="doc-comment-reply-input"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="hidden text-[11px] text-muted-foreground sm:inline">{m.comments.shortcutHint}</span>
              <div className="ml-auto flex items-center gap-1.5">
                <Button type="button" size="sm" variant="ghost" onClick={onToggleReply}>
                  {m.comments.cancel}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={onSendReply}
                  disabled={!replyDraft.trim() || replyPending}
                  data-testid="doc-comment-reply-send"
                >
                  <Send className="mr-1 size-3.5" aria-hidden />
                  {m.comments.replySend}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Dedicated bottom action bar — clean tap targets on mobile, 2-step delete confirmation */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-muted/20 px-3.5 py-2">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant={replyOpen ? "secondary" : "ghost"}
            onClick={onToggleReply}
            className="h-7 px-2 text-xs"
            data-testid="doc-comment-reply-btn"
          >
            <CornerDownRight className="mr-1 size-3.5" aria-hidden />
            <span>{m.comments.replyAction}</span>
            {thread.replies.length > 0 && (
              <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.25 text-[10px] font-semibold tabular-nums text-muted-foreground">
                {thread.replies.length}
              </span>
            )}
          </Button>
        </div>

        <div className="flex items-center gap-1">
          {isResolved ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onReopen}
              disabled={statusPending}
              className="h-7 px-2 text-xs"
              data-testid="doc-comment-reopen-btn"
            >
              <RotateCcw className="mr-1 size-3.5" aria-hidden />
              {m.comments.reopenAction}
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant={resolveOpen ? "secondary" : "ghost"}
              onClick={onToggleResolve}
              disabled={statusPending}
              className="h-7 px-2 text-xs text-emerald-700 hover:bg-emerald-500/10 hover:text-emerald-800 dark:text-emerald-400"
              data-testid="doc-comment-resolve-btn"
            >
              <CheckCircle2 className="mr-1 size-3.5" aria-hidden />
              {m.comments.resolveAction}
            </Button>
          )}

          {canDelete &&
            (deleteConfirmOpen ? (
              <div className="flex items-center gap-1 rounded-md border border-destructive/30 bg-destructive/10 px-2 py-0.5 text-xs">
                <span className="hidden text-[11px] font-medium text-destructive sm:inline">
                  {m.comments.confirmDeletePrompt}
                </span>
                <button
                  type="button"
                  onClick={onConfirmDelete}
                  disabled={deletePending}
                  className="rounded bg-destructive px-2 py-0.5 text-[11px] font-medium text-destructive-foreground hover:opacity-90 disabled:opacity-50"
                  data-testid="doc-comment-delete-confirm"
                >
                  {m.comments.deleteAction}
                </button>
                <button
                  type="button"
                  onClick={onRequestDelete}
                  className="px-1 text-[11px] text-muted-foreground hover:text-foreground"
                >
                  {m.comments.cancel}
                </button>
              </div>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={onRequestDelete}
                disabled={deletePending}
                aria-label={m.comments.deleteAction}
                className="h-7 px-2 text-muted-foreground hover:text-destructive"
                data-testid="doc-comment-delete-btn"
              >
                <Trash2 className="size-3.5" aria-hidden />
              </Button>
            ))}
        </div>
      </div>
    </article>
  );
}
