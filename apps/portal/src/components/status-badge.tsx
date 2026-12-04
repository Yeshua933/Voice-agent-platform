import { callsMessages as m } from "../messages/calls";
import { Badge } from "./ui/badge";

const statusTone = {
  live: "live",
  ringing: "warn",
  ended: "neutral",
  failed: "live",
  abandoned: "warn",
} as const;

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge tone={statusTone[status as keyof typeof statusTone] ?? "neutral"} className={className}>
      {status === "live" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-live" aria-hidden />}
      {m.status[status] ?? status}
    </Badge>
  );
}
