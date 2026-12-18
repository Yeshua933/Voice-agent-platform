// Pluggable daily token budget store.
// Start with InMemoryDailyBudgetStore for single-node apps; swap in Postgres or Redis
// behind the same interface when scaling horizontally across multiple instances.

export interface TokenBudgetStore {
  remaining(scopeKey: string, cap: number): Promise<number> | number;
  record(scopeKey: string, tokensUsed: number, cap: number): Promise<number> | number;
}

function utcDay(): string {
  return new Date().toISOString().slice(0, 10);
}

export class InMemoryDailyBudgetStore implements TokenBudgetStore {
  private readonly usage = new Map<string, { day: string; tokens: number }>();

  remaining(scopeKey: string, cap: number): number {
    const entry = this.usage.get(scopeKey);
    if (!entry || entry.day !== utcDay()) return cap;
    return Math.max(0, cap - entry.tokens);
  }

  record(scopeKey: string, tokensUsed: number, cap: number): number {
    const day = utcDay();
    const prev = this.usage.get(scopeKey);
    const next = (prev && prev.day === day ? prev.tokens : 0) + Math.max(0, tokensUsed);
    this.usage.set(scopeKey, { day, tokens: next });
    return Math.max(0, cap - next);
  }
}

export const defaultBudgetStore = new InMemoryDailyBudgetStore();
