// Cost capture: what each part of a call costs to run (plan: call-measurement.md).
// The agent stores raw quantities from usage events and prices them with the rate in
// effect today (price_rates). Money is computed in SQL as numeric, never floating point.

import { and, desc, eq, gt, isNull, lte, or, sql } from "drizzle-orm";
import type pg from "pg";
import { NOTIFY_CHANNEL, schema, withTenant, type CallNotification, type Db } from "@vap/db";
import type { ClaimedCall } from "./calls.js";

const { calls, costLines, priceRates } = schema;

/** One priced quantity, e.g. 812 audio input tokens of gpt-realtime-2.1-mini. */
export interface CostComponent {
  provider: string;
  /** price_rates.sku, e.g. "gpt-realtime-2.1-mini/audio_input". */
  sku: string;
  /** Name stored in cost_lines.quantities, e.g. "audio_input_tokens". */
  key: string;
  quantity: number;
}

/** Usage on response.done (openai SDK v6 RealtimeResponseUsage). */
export interface TurnUsage {
  input_token_details?: {
    audio_tokens?: number;
    text_tokens?: number;
    cached_tokens_details?: { audio_tokens?: number; text_tokens?: number };
  };
  output_token_details?: { audio_tokens?: number; text_tokens?: number };
}

/** Usage on conversation.item.input_audio_transcription.completed: tokens or duration, depending on the model. */
export type TranscriptionUsage =
  | { type: "tokens"; input_tokens: number; output_tokens: number; input_token_details?: { audio_tokens?: number; text_tokens?: number } }
  | { type: "duration"; seconds: number };

/**
 * Split one agent turn's usage into priced components. Assumption (to confirm at H1):
 * input audio_tokens and text_tokens include the cached tokens listed in cached_tokens_details.
 */
export function turnComponents(model: string, usage: TurnUsage): CostComponent[] {
  const input = usage.input_token_details ?? {};
  const cached = input.cached_tokens_details ?? {};
  const output = usage.output_token_details ?? {};
  const c = (sku: string, key: string, quantity: number | undefined): CostComponent => ({
    provider: "openai",
    sku: `${model}/${sku}`,
    key,
    quantity: Math.max(0, quantity ?? 0),
  });
  return [
    c("audio_input", "audio_input_tokens", (input.audio_tokens ?? 0) - (cached.audio_tokens ?? 0)),
    c("audio_input_cached", "audio_input_cached_tokens", cached.audio_tokens),
    c("text_input", "text_input_tokens", (input.text_tokens ?? 0) - (cached.text_tokens ?? 0)),
    c("text_input_cached", "text_input_cached_tokens", cached.text_tokens),
    c("audio_output", "audio_output_tokens", output.audio_tokens),
    c("text_output", "text_output_tokens", output.text_tokens),
  ].filter((x) => x.quantity > 0);
}

export function transcriptionComponents(model: string, usage: TranscriptionUsage): CostComponent[] {
  if (usage.type === "duration") {
    return [{ provider: "openai", sku: `${model}/audio_duration`, key: "audio_minutes", quantity: usage.seconds / 60 }];
  }
  const audio = usage.input_token_details?.audio_tokens ?? usage.input_tokens;
  return [
    { provider: "openai", sku: `${model}/audio_input`, key: "audio_input_tokens", quantity: audio },
    { provider: "openai", sku: `${model}/text_output`, key: "text_output_tokens", quantity: usage.output_tokens },
  ].filter((x) => x.quantity > 0);
}

/** How many quantities one price unit covers. */
function unitSize(unit: string): number | null {
  if (unit === "1M tokens") return 1_000_000;
  if (unit === "minute") return 1;
  return null; // e.g. "month": not a per-call cost
}

async function rateInEffect(db: Db, provider: string, sku: string) {
  const today = sql`current_date`;
  const [rate] = await db
    .select()
    .from(priceRates)
    .where(
      and(
        eq(priceRates.provider, provider),
        eq(priceRates.sku, sku),
        lte(priceRates.effectiveFrom, today),
        or(isNull(priceRates.effectiveTo), gt(priceRates.effectiveTo, today)),
      ),
    )
    .orderBy(desc(priceRates.effectiveFrom))
    .limit(1);
  return rate;
}

async function insertPriced(
  db: Db,
  call: ClaimedCall,
  line: { part: "turn" | "caller_transcription" | "phone"; seq: number | null; basis: "measured" | "estimated" },
  component: CostComponent,
): Promise<void> {
  const rate = await rateInEffect(db, component.provider, component.sku);
  const size = rate ? unitSize(rate.unit) : null;
  if (!rate || !size) {
    console.warn(`Call ${call.callId}: no per-call price for ${component.provider} ${component.sku}; saved at $0`);
  }
  await db.insert(costLines).values({
    callId: call.callId,
    tenantId: call.tenantId,
    seq: line.seq,
    part: line.part,
    provider: component.provider,
    quantities: { [component.key]: component.quantity, sku: component.sku },
    rateId: rate && size ? rate.id : null,
    costUsd:
      rate && size
        ? sql`round(${component.quantity}::numeric * ${rate.usdPerUnit}::numeric / ${size}, 6)`
        : "0",
    basis: line.basis,
  });
}

/**
 * Phone line estimate: the call's length so far, rounded up to whole minutes (Twilio bills per
 * started minute), times each phone rate. One line per rate (e.g. the call into the number and
 * the onward SIP leg to OpenAI), replaced each time it is updated. The actual Twilio charge
 * replaces it later.
 */
async function refreshPhoneEstimate(db: Db, call: ClaimedCall, phoneSku: string): Promise<void> {
  await db.delete(costLines).where(and(eq(costLines.callId, call.callId), eq(costLines.part, "phone")));
  const [row] = await db
    .select({
      minutes: sql<number>`greatest(1, ceil(extract(epoch from (coalesce(${calls.endedAt}, now()) - ${calls.startedAt})) / 60))::int`,
    })
    .from(calls)
    .where(eq(calls.id, call.callId));
  for (const entry of phoneSkus(phoneSku)) {
    const [provider, ...skuParts] = entry.split("/");
    await insertPriced(db, call, { part: "phone", seq: null, basis: "estimated" }, {
      provider: provider!,
      sku: skuParts.join("/"),
      key: "billed_minutes",
      quantity: row?.minutes ?? 1,
    });
  }
}

/** "twilio/a, twilio/b" → ["twilio/a", "twilio/b"]: one phone rate per billed leg of the call. */
export function phoneSkus(setting: string): string[] {
  return setting.split(",").map((s) => s.trim()).filter(Boolean);
}

/** Recompute the call's running total and tell listeners. */
async function refreshTotal(db: Db, call: ClaimedCall): Promise<void> {
  await db
    .update(calls)
    .set({
      costTotalUsd: sql`(SELECT coalesce(sum(cost_usd), 0) FROM cost_lines WHERE call_id = ${call.callId})`,
      costBasis: sql`(CASE WHEN EXISTS (SELECT 1 FROM cost_lines WHERE call_id = ${call.callId} AND basis = 'estimated')
                      THEN 'estimated' ELSE 'measured' END)::cost_basis`,
    })
    .where(eq(calls.id, call.callId));
  const payload: CallNotification = { tenant_id: call.tenantId, call_id: call.callId, kind: "cost", seq: null };
  await db.execute(sql`SELECT pg_notify(${NOTIFY_CHANNEL}, ${JSON.stringify(payload)})`);
}

export interface CostSettings {
  /**
   * price_rates provider/sku for each billed leg of the phone call, comma-separated. Default
   * (TwiML Bin route): the call into the local number plus the onward SIP leg to OpenAI.
   */
  phoneSku: string;
}

/** Save one billable piece of the call, refresh the phone estimate and the call total, in one transaction. */
export async function recordCost(
  pool: pg.Pool,
  call: ClaimedCall,
  settings: CostSettings,
  line: { part: "turn" | "caller_transcription"; seq: number | null; components: CostComponent[] },
): Promise<void> {
  await withTenant(pool, call.tenantId, async (db) => {
    for (const component of line.components) {
      await insertPriced(db, call, { part: line.part, seq: line.seq, basis: "measured" }, component);
    }
    await refreshPhoneEstimate(db, call, settings.phoneSku);
    await refreshTotal(db, call);
  });
}

/** Final phone estimate when the call ends. */
export async function finishCallCost(pool: pg.Pool, call: ClaimedCall, settings: CostSettings): Promise<void> {
  await withTenant(pool, call.tenantId, async (db) => {
    await refreshPhoneEstimate(db, call, settings.phoneSku);
    await refreshTotal(db, call);
  });
}
