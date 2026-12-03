// The real-time signal from the agent to the portal. The agent calls pg_notify in the same
// transaction as the insert, so a listener is told only after the row is committed.
// The payload carries IDs only; the portal reads the row itself (tenant checked).

export const NOTIFY_CHANNEL = "call_events";

export interface CallNotification {
  tenant_id: string;
  call_id: string;
  /** "line": a transcript line was added (seq set). "status": the call's status changed. "cost": its cost total changed. */
  kind: "line" | "status" | "cost";
  seq: number | null;
}
