// Running tools the model calls during a call, and logging each one (tool_calls) so the
// portal can show it in the transcript. Arguments are stored with personal data masked.
import { and, eq, sql } from "drizzle-orm";
import type pg from "pg";
import { NOTIFY_CHANNEL, schema, withTenant, type CallNotification, type Db } from "@vap/db";
import type { ClaimedCall } from "./calls.js";

const { toolCalls, transcriptLines } = schema;

export interface ToolResult {
  /** Sent back to the model. */
  output: Record<string, unknown>;
  /** One short line for the transcript, without personal data. */
  summary: string;
  costUsd?: string;
}

type ToolRunner = (args: Record<string, unknown>) => Promise<ToolResult>;

/** Implementations, by name. Must match TOOL_CATALOG in @vap/context. */
const RUNNERS: Record<string, ToolRunner> = {
  test_lookup: async (args) => ({
    output: { ok: true, message: "Esto es una prueba; no hay información real." },
    summary: `test reply for topic "${String(args.topic ?? "").slice(0, 40)}"`,
  }),
};

/**
 * Mask personal data in tool arguments before they are stored: phone-like digit runs keep
 * their last 4 digits, emails keep their domain. (Names are not detected yet.)
 */
export function maskArguments(value: unknown): unknown {
  if (typeof value === "string") {
    return value
      .replace(/[\w.+-]+@([\w-]+\.[\w.-]+)/g, (_m, domain: string) => `•••@${domain}`)
      .replace(/(?:\+?\d[\d\s().-]{5,}\d)/g, (m) => {
        const digits = m.replace(/\D/g, "");
        return digits.length >= 7 ? `••••${digits.slice(-4)}` : m;
      });
  }
  if (Array.isArray(value)) return value.map(maskArguments);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, maskArguments(v)]));
  return value;
}

async function notify(db: Db, call: ClaimedCall, seq: number) {
  const payload: CallNotification = { tenant_id: call.tenantId, call_id: call.callId, kind: "tool", seq };
  await db.execute(sql`SELECT pg_notify(${NOTIFY_CHANNEL}, ${JSON.stringify(payload)})`);
}

/**
 * Log, check and run one tool call. Returns what to send back to the model. A tool that is
 * not turned on for the call's context version is refused (and logged as an error).
 */
export async function handleToolCall(pool: pg.Pool, call: ClaimedCall, name: string, rawArguments: string): Promise<Record<string, unknown>> {
  let args: Record<string, unknown> = {};
  try {
    args = JSON.parse(rawArguments || "{}") as Record<string, unknown>;
  } catch {
    args = { unparsed: rawArguments.slice(0, 200) };
  }
  const started = Date.now();
  // The tool line sits after the latest transcript line.
  const { id, seq } = await withTenant(pool, call.tenantId, async (db) => {
    const [{ seq }] = await db
      .select({ seq: sql<number>`coalesce(max(${transcriptLines.seq}), 0)` })
      .from(transcriptLines)
      .where(eq(transcriptLines.callId, call.callId));
    const [row] = await db
      .insert(toolCalls)
      .values({ callId: call.callId, tenantId: call.tenantId, seq: seq!, name, argumentsMasked: maskArguments(args) as object, status: "running" })
      .returning({ id: toolCalls.id });
    await notify(db, call, seq!);
    return { id: row!.id, seq: seq! };
  });

  let status: "ok" | "error" = "ok";
  let result: ToolResult;
  const runner = call.enabledTools.includes(name) ? RUNNERS[name] : undefined;
  if (!runner) {
    status = "error";
    result = { output: { ok: false, error: "Esta herramienta no está disponible." }, summary: call.enabledTools.includes(name) ? "unknown tool" : "refused: not turned on for this business" };
  } else {
    try {
      result = await runner(args);
    } catch (error) {
      status = "error";
      result = { output: { ok: false, error: "La herramienta falló." }, summary: `failed: ${(error as Error).message.slice(0, 80)}` };
    }
  }

  await withTenant(pool, call.tenantId, async (db) => {
    await db
      .update(toolCalls)
      .set({ status, durationMs: Date.now() - started, resultSummary: result.summary, costUsd: result.costUsd ?? "0" })
      .where(and(eq(toolCalls.id, id), eq(toolCalls.callId, call.callId)));
    await notify(db, call, seq);
  });
  return result.output;
}
