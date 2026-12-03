// Single-process pilot only. Durable idempotency is required before scaling.
export class CallRegistry {
  private readonly attempts = new Map<string, Promise<void>>();
  constructor(private readonly max = 10000) {}

  acceptOnce(callId: string, accept: () => Promise<void>): Promise<void> {
    const existing = this.attempts.get(callId);
    if (existing) return existing;
    if (this.attempts.size >= this.max) return Promise.reject(new Error("Call registry capacity reached"));
    const attempt = Promise.resolve().then(accept).catch((error: unknown) => {
      this.attempts.delete(callId);
      throw error;
    });
    this.attempts.set(callId, attempt);
    return attempt;
  }
}
