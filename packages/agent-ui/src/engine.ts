// Generic low-token OpenAI-compatible agent-first turn engine.
// Works across OpenAI nano/mini, Gemini OpenAI-compat, Ollama, vLLM, or OpenRouter,
// with strict output token caps, sliding history, bounded tool rounds, and zero-token fallback.
import { defaultBudgetStore, type TokenBudgetStore } from "./budget.js";
import {
  compactScreenContext,
  type ActionProposalBase,
  type AgentTurnReply,
  type AssistantChatMessage,
  type AssistantUiCommand,
  type OpenAiToolSpec,
  type ScreenContextSnapshot,
} from "./protocol.js";

export interface AgentRuntimeConfig {
  provider: "openai" | "local";
  model: string;
  apiBase: string;
  apiKey: string | null;
  maxOutputTokens: number;
  maxHistoryMessages: number;
  maxHistoryCharsPerMessage: number;
  maxToolRounds: number;
  dailyTokenCap: number;
  timeoutMs: number;
}

export function agentConfigFromEnv(env: NodeJS.ProcessEnv = process.env): AgentRuntimeConfig {
  const mode = (env.ASSISTANT_PROVIDER ?? "auto").trim().toLowerCase();
  const apiKey = env.ASSISTANT_API_KEY?.trim() || env.OPENAI_API_KEY?.trim() || null;
  const provider: "openai" | "local" = mode === "local" ? "local" : apiKey ? "openai" : "local";
  const model = env.ASSISTANT_MODEL?.trim() || "gpt-4.1-nano";
  const apiBase = (env.ASSISTANT_API_BASE?.trim() || "https://api.openai.com/v1").replace(/\/+$/, "");
  const maxOutputTokens = Math.min(800, Math.max(120, Number(env.ASSISTANT_MAX_OUTPUT_TOKENS) || 380));
  const dailyTokenCap = Math.max(5_000, Number(env.ASSISTANT_DAILY_TOKEN_CAP) || 100_000);
  return {
    provider,
    model,
    apiBase,
    apiKey,
    maxOutputTokens,
    maxHistoryMessages: 6,
    maxHistoryCharsPerMessage: 450,
    maxToolRounds: 2,
    dailyTokenCap,
    timeoutMs: 25_000,
  };
}

export function buildStandardSystemPrompt(input: {
  appName: string;
  languageLabel: string;
  roleLabel: string;
  scopeLabel: string;
  screen: ScreenContextSnapshot;
  extraRules?: readonly string[];
}): string {
  const screenJson = compactScreenContext(input.screen);
  const rules = [
    "- Ground answers in SCREEN_CONTEXT and tools; never invent prices, metrics, or facts.",
    "- For navigation, call navigate_to. For writes, call the matching propose_* tool—never claim a write happened before the user confirms.",
    "- Keep replies brief (2-5 short lines or bullets) to minimize tokens.",
    ...(input.extraRules ?? []),
  ];
  return [
    `You are the embedded agent-first copilot for ${input.appName}. Reply concisely in ${input.languageLabel}.`,
    `User role: ${input.roleLabel}. Active scope: ${input.scopeLabel}.`,
    `Rules:`,
    ...rules,
    `SCREEN_CONTEXT=${screenJson}`,
  ].join("\n");
}

interface ChatCompletionMessage {
  role: "system" | "user" | "assistant" | "tool";
  content?: string | null;
  tool_call_id?: string;
  tool_calls?: Array<{ id: string; type: "function"; function: { name: string; arguments: string } }>;
}

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
      tool_calls?: Array<{ id: string; type: "function"; function: { name: string; arguments: string } }>;
    };
  }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
}

async function callOpenAiCompatibleChat(
  cfg: AgentRuntimeConfig,
  messages: ChatCompletionMessage[],
  tools: OpenAiToolSpec[],
): Promise<ChatCompletionResponse> {
  const isOfficialOpenAi = cfg.apiBase.includes("api.openai.com");
  const body: Record<string, unknown> = {
    model: cfg.model,
    messages,
    ...(isOfficialOpenAi ? { max_completion_tokens: cfg.maxOutputTokens } : { max_tokens: cfg.maxOutputTokens }),
  };
  if (tools.length) {
    body.tools = tools;
    body.tool_choice = "auto";
  }
  const res = await fetch(`${cfg.apiBase}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
    },
    signal: AbortSignal.timeout(cfg.timeoutMs),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Assistant model HTTP ${res.status}: ${errText.slice(0, 140)}`);
  }
  return (await res.json()) as ChatCompletionResponse;
}

export interface AgentTurnCollector<TProposal extends ActionProposalBase> {
  commands: AssistantUiCommand[];
  proposals: TProposal[];
  toolsUsed: string[];
}

export async function runAgentTurn<TProposal extends ActionProposalBase>(input: {
  config: AgentRuntimeConfig;
  budgetStore?: TokenBudgetStore;
  scopeKey: string;
  systemPrompt: string;
  messages: AssistantChatMessage[];
  tools: OpenAiToolSpec[];
  executeTool: (name: string, args: Record<string, unknown>, collector: AgentTurnCollector<TProposal>) => Promise<string>;
  fallback: (
    userMessage: string,
    collector: AgentTurnCollector<TProposal>,
    dailyRemaining: number,
    reason?: "cap_reached" | "upstream_error",
    errorMessage?: string,
  ) => Promise<AgentTurnReply<TProposal>>;
  emptyFallbackText?: string;
}): Promise<AgentTurnReply<TProposal>> {
  const { config: cfg, scopeKey } = input;
  const budget = input.budgetStore ?? defaultBudgetStore;
  const remaining = await budget.remaining(scopeKey, cfg.dailyTokenCap);
  const collector: AgentTurnCollector<TProposal> = { commands: [], proposals: [], toolsUsed: [] };
  const lastUserMsg = [...input.messages].reverse().find((m) => m.role === "user")?.content ?? "";

  if (cfg.provider === "local") {
    return input.fallback(lastUserMsg, collector, remaining);
  }
  if (remaining <= 0) {
    return input.fallback(lastUserMsg, collector, 0, "cap_reached");
  }

  const recentHistory: ChatCompletionMessage[] = input.messages.slice(-cfg.maxHistoryMessages).map((m) => ({
    role: m.role,
    content: m.content.slice(0, cfg.maxHistoryCharsPerMessage),
  }));

  const conversation: ChatCompletionMessage[] = [{ role: "system", content: input.systemPrompt }, ...recentHistory];
  let inputTokens = 0;
  let outputTokens = 0;

  try {
    const maxLoops = cfg.maxToolRounds + 1;
    for (let round = 0; round < maxLoops; round++) {
      const resp = await callOpenAiCompatibleChat(cfg, conversation, round < cfg.maxToolRounds ? input.tools : []);
      inputTokens += resp.usage?.prompt_tokens ?? 0;
      outputTokens += resp.usage?.completion_tokens ?? 0;

      const msg = resp.choices?.[0]?.message;
      const toolCalls = msg?.tool_calls ?? [];

      if (!toolCalls.length || round === cfg.maxToolRounds) {
        const totalTokens = inputTokens + outputTokens;
        const left = await budget.record(scopeKey, totalTokens, cfg.dailyTokenCap);
        return {
          reply: (msg?.content ?? "").trim() || input.emptyFallbackText || "Done.",
          commands: collector.commands,
          proposals: collector.proposals,
          toolsUsed: collector.toolsUsed,
          usage: {
            provider: "openai",
            model: cfg.model,
            inputTokens,
            outputTokens,
            totalTokens,
            dailyRemaining: left,
          },
        };
      }

      conversation.push({ role: "assistant", content: msg?.content ?? null, tool_calls: toolCalls });
      for (const tc of toolCalls.slice(0, 3)) {
        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = JSON.parse(tc.function.arguments || "{}") as Record<string, unknown>;
        } catch {
          parsedArgs = {};
        }
        const toolResult = await input.executeTool(tc.function.name, parsedArgs, collector);
        conversation.push({
          role: "tool",
          tool_call_id: tc.id,
          content: toolResult,
        });
      }
    }
  } catch (err) {
    return input.fallback(lastUserMsg, collector, remaining, "upstream_error", (err as Error).message.slice(0, 80));
  }

  return input.fallback(lastUserMsg, collector, remaining);
}
