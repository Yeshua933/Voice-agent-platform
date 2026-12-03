// The real-time signal from the agent to the portal. The agent calls pg_notify in the same
// transaction as the insert, so a listener is told only after the row is committed.
// The payload carries IDs only; the portal reads the row itself (tenant checked).

export const NOTIFY_CHANNEL = "call_events";

export interface CallNotification {
  tenant_id: string;
  call_id: string;
  /** "line": a transcript line was added (seq set). "status": the call's status changed. "cost": its cost total changed. "score": it was scored. "follow_up": its follow-up status, note or assignee changed. "tool": a tool call started or finished (seq = the line it follows). */
  kind: "line" | "status" | "cost" | "score" | "follow_up" | "tool";
  seq: number | null;
}

/** Channel the agent uses to wake the scoring worker when it queues a job. Payload: none. */
export const SCORE_JOBS_CHANNEL = "score_jobs";
