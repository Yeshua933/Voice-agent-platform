import { callsMessages as m } from "../messages/calls";
import { cn } from "../lib/utils";
import { Badge } from "./ui/badge";

const statusClass: Record<string, string> = {
  live: "border-live text-live",
  ringing: "border-warn text-warn",
  ended: "text-muted-foreground",
  failed: "border-live text-live",
  abandoned: "text-warn",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge className={cn(statusClass[status], className)}>
      {status === "live" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-live" aria-hidden />}
      {m.status[status] ?? status}
    </Badge>
  );
}
