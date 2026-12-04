// Cost guard in the agent (billing plan B0): refuse a number that calls too often, refuse new
// calls when the platform is over budget and the stop is on, and end calls that run too long.
import { createHmac, randomBytes } from "node:crypto";
import type pg from "pg";
import { costGuardSettings, overBudget, type CostGuardSettings } from "@vap/db";

/** Settings are read at most every 30 s, so a change in the console applies within half a minute. */
export class GuardSettings {
  private cached: { at: number; value: CostGuardSettings } | null = null;
  constructor(private readonly pool: pg.Pool) {}
  async get(): Promise<CostGuardSettings> {
    if (!this.cached || Date.now() - this.cached.at > 30_000) this.cached = { at: Date.now(), value: await costGuardSettings(this.pool) };
    return this.cached.value;
  }
}

/**
 * Counts calls per calling number in a sliding window, in memory. The number is never kept: only
 * a keyed hash (the key is random per process), so the counts mean nothing outside this process.
 * One agent process today; several would each count their own share.
 */
export class RepeatCallerLimiter {
  private readonly key = randomBytes(32);
  private readonly seen = new Map<string, Map<string, number>>();

  private hash(number: string): string {
    return createHmac("sha256", this.key).update(number).digest("base64url");
  }

  /** Record a call (once per call ID) and say whether it is over the limit. */
  check(number: string, callId: string, limit: number, windowMinutes: number, now = Date.now()): { allowed: boolean; recent: number } {
    const id = this.hash(number);
    const calls = this.seen.get(id) ?? new Map<string, number>();
    const since = now - windowMinutes * 60_000;
    for (const [c, at] of calls) if (at < since) calls.delete(c);
    if (!calls.has(callId)) calls.set(callId, now);
    this.seen.set(id, calls);
    return { allowed: limit <= 0 || calls.size <= limit, recent: calls.size };
  }

  /** Drop numbers with no recent calls, so memory stays small. */
  sweep(windowMinutes: number, now = Date.now()): void {
    const since = now - windowMinutes * 60_000;
    for (const [id, calls] of this.seen) {
      for (const [c, at] of calls) if (at < since) calls.delete(c);
      if (calls.size === 0) this.seen.delete(id);
    }
  }
}

export async function budgetStopped(pool: pg.Pool, settings: CostGuardSettings): Promise<boolean> {
  return settings.stopNewCallsAtBudget && (await overBudget(pool, settings));
}
