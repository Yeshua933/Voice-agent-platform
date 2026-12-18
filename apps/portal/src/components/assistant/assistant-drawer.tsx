// Collapsible right-side agent-first assistant drawer.
// Reads compact live ScreenContextSnapshot, sends low-token turns, executes navigation,
// and gates all write proposals behind explicit Confirm / Dismiss controls.
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { ArrowRight, Check, Code2, Loader2, Send, Sparkles, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAssistantScreenSnapshot } from "../../lib/assistant-context";
import {
  compactScreenContext,
  type AssistantActionProposal,
  type AssistantChatMessage,
  type AssistantTurnUsage,
  type AssistantUiCommand,
} from "../../lib/assistant-types";
import { currentLocale } from "../../lib/i18n";
import { resolveScreenMeta } from "../../lib/screen-catalog";
import { cn } from "../../lib/utils";
import { assistantMessages as m } from "../../messages/assistant";
import { askAssistant, confirmAssistantAction } from "../../server/fns";
import type { Shell } from "../shell/types";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { DialogTitle, Sheet, SheetContent } from "../ui/dialog";
import { toast } from "../ui/toaster";

interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  content: string;
  commands?: AssistantUiCommand[];
  proposals?: AssistantActionProposal[];
  usage?: AssistantTurnUsage;
}

type ProposalState = "pending" | "applying" | "applied" | "dismissed";

export function useAssistantShortcut(toggle: () => void, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === ".") {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle, enabled]);
}

export function AssistantDrawer({ shell, open, onOpenChange }: { shell: Shell; open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const locale = currentLocale();
  const snapshot = useAssistantScreenSnapshot(shell, locale);
  const screenMeta = resolveScreenMeta(snapshot.pathname);
  const compactJson = compactScreenContext(snapshot);

  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [showContext, setShowContext] = useState(false);
  const [proposalStates, setProposalStates] = useState<Record<string, ProposalState>>({});
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [turns, busy, open]);

  const sendPrompt = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || busy) return;
    const userTurn: ChatTurn = { id: `u-${Date.now()}`, role: "user", content: text };
    const nextTurns = [...turns, userTurn];
    setTurns(nextTurns);
    setInput("");
    setBusy(true);
    try {
      const history: AssistantChatMessage[] = nextTurns.slice(-8).map((t) => ({ role: t.role, content: t.content }));
      const res = await askAssistant({ data: { messages: history, screen: snapshot } });
      setTurns((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: res.reply,
          commands: res.commands,
          proposals: res.proposals,
          usage: res.usage,
        },
      ]);
    } catch (err) {
      toast.error((err as Error).message || m.errorFallback);
    } finally {
      setBusy(false);
    }
  };

  const applyProposal = async (proposal: AssistantActionProposal) => {
    setProposalStates((s) => ({ ...s, [proposal.id]: "applying" }));
    try {
      const res = await confirmAssistantAction({ data: { proposal } });
      setProposalStates((s) => ({ ...s, [proposal.id]: "applied" }));
      toast.success(res.message);
      for (const key of res.invalidate) {
        await queryClient.invalidateQueries({ queryKey: [key] });
      }
      await router.invalidate();
    } catch (err) {
      setProposalStates((s) => ({ ...s, [proposal.id]: "pending" }));
      toast.error((err as Error).message || m.errorFallback);
    }
  };

  const navigate = async (to: string) => {
    await router.navigate({ to });
  };

  const quickPrompts = locale === "es-MX" ? screenMeta.quickPrompts.es : screenMeta.quickPrompts.en;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex h-dvh w-full max-w-md flex-col gap-0 p-0 sm:max-w-md"
        aria-describedby={undefined}
        closeLabel={m.close}
        data-testid="assistant-drawer"
      >
        {/* Header */}
        <div className="border-b border-border px-4 py-3 pr-11">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" aria-hidden />
            <DialogTitle className="text-base font-semibold">{m.title}</DialogTitle>
            <Badge tone="info" className="ml-auto font-mono text-[10px]">
              {shell.assistant.model}
            </Badge>
          </div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="truncate text-xs text-muted-foreground">
              {shell.assistant.scope === "platform" ? m.subtitleOwner : m.subtitleBusiness}
            </p>
            {turns.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setTurns([]);
                  setProposalStates({});
                }}
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                data-testid="assistant-clear"
              >
                <Trash2 className="size-3" aria-hidden />
                {m.clear}
              </button>
            )}
          </div>
        </div>

        {/* Live Screen & Layout Context Pill */}
        <div className="border-b border-border bg-muted/30 px-4 py-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 truncate">
              <span className="text-muted-foreground">{m.screenLabel}: </span>
              <span className="font-medium" data-testid="assistant-screen-title">
                {snapshot.title}
              </span>
              <span className="text-muted-foreground"> · {snapshot.layout}</span>
              {snapshot.preset && <span className="text-muted-foreground"> · {snapshot.preset}</span>}
            </div>
            <button
              type="button"
              onClick={() => setShowContext((v) => !v)}
              className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
              data-testid="assistant-toggle-context"
            >
              <Code2 className="size-3" aria-hidden />
              {showContext ? m.hideContext : m.inspectContext}
            </button>
          </div>
          {showContext && (
            <div className="mt-2 space-y-1">
              <div className="text-[11px] text-muted-foreground">{m.contextBytes(compactJson.length)}</div>
              <pre className="max-h-36 overflow-auto rounded border border-border bg-background p-2 font-mono text-[11px] leading-snug text-foreground">
                {JSON.stringify(JSON.parse(compactJson), null, 2)}
              </pre>
            </div>
          )}
        </div>

        {/* Messages */}
        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {turns.length === 0 ? (
            <div className="space-y-4 py-4">
              <div className="space-y-1">
                <p className="text-sm font-medium">{m.emptyTitle}</p>
                <p className="text-xs text-muted-foreground">{m.emptyBody}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendPrompt(prompt)}
                    className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-left text-xs text-foreground transition-colors hover:border-primary/40 hover:bg-accent"
                    data-testid="assistant-quick-prompt"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            turns.map((turn) => (
              <div key={turn.id} className={cn("flex flex-col gap-1.5", turn.role === "user" ? "items-end" : "items-start")}>
                <div
                  className={cn(
                    "max-w-[92%] whitespace-pre-wrap rounded-lg px-3 py-2 text-sm leading-relaxed",
                    turn.role === "user" ? "bg-primary text-primary-foreground" : "border border-border bg-surface text-foreground",
                  )}
                  data-testid={turn.role === "user" ? "assistant-msg-user" : "assistant-msg-bot"}
                >
                  {turn.content}
                </div>

                {/* One-click navigation buttons */}
                {turn.commands && turn.commands.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {turn.commands.map((cmd) => (
                      <Button
                        key={`${turn.id}-${cmd.to}`}
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1 text-xs"
                        onClick={() => void navigate(cmd.to)}
                        data-testid="assistant-nav-cmd"
                      >
                        <span>{cmd.label}</span>
                        <ArrowRight className="size-3" aria-hidden />
                      </Button>
                    ))}
                  </div>
                )}

                {/* Confirmation-gated write proposals */}
                {turn.proposals && turn.proposals.length > 0 && (
                  <div className="w-full space-y-2">
                    {turn.proposals.map((prop) => {
                      const st = proposalStates[prop.id] ?? "pending";
                      return (
                        <div
                          key={prop.id}
                          className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs"
                          data-testid="assistant-proposal-card"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-foreground">{prop.title}</span>
                            <Badge tone={st === "applied" ? "ok" : st === "dismissed" ? "neutral" : "info"}>
                              {st === "applied" ? m.applied : st === "dismissed" ? m.dismissed : m.confirmTitle}
                            </Badge>
                          </div>
                          <p className="mt-1 text-muted-foreground">{prop.summary}</p>
                          {st === "pending" || st === "applying" ? (
                            <div className="mt-2.5 flex items-center gap-2">
                              <Button
                                size="sm"
                                className="h-7 gap-1 text-xs"
                                disabled={st === "applying"}
                                onClick={() => void applyProposal(prop)}
                                data-testid="assistant-proposal-apply"
                              >
                                {st === "applying" ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <Check className="size-3" aria-hidden />}
                                {st === "applying" ? m.applying : m.confirm}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 gap-1 text-xs"
                                disabled={st === "applying"}
                                onClick={() => setProposalStates((s) => ({ ...s, [prop.id]: "dismissed" }))}
                                data-testid="assistant-proposal-dismiss"
                              >
                                <X className="size-3" aria-hidden />
                                {m.dismiss}
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Low-token telemetry */}
                {turn.usage && (
                  <span className="font-mono text-[10px] text-muted-foreground" data-testid="assistant-token-usage">
                    {m.tokenLine(turn.usage.model, turn.usage.inputTokens, turn.usage.outputTokens)}
                  </span>
                )}
              </div>
            ))
          )}

          {busy && (
            <div className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
              <span>{m.thinking}</span>
            </div>
          )}
        </div>

        {/* Composer */}
        <form
          className="border-t border-border bg-background p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt(input);
          }}
        >
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendPrompt(input);
                }
              }}
              placeholder={m.placeholder}
              disabled={busy}
              className="max-h-28 min-h-[2.5rem] flex-1 resize-none rounded-md border border-input bg-surface px-3 py-2 text-sm outline-none focus:border-primary"
              data-testid="assistant-input"
            />
            <Button type="submit" size="sm" disabled={busy || !input.trim()} className="h-9 px-3" aria-label={m.send} data-testid="assistant-send">
              <Send className="size-4" aria-hidden />
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
