import { useEffect, useState } from "react";

export function formatDuration(seconds: number | null) {
  if (seconds === null || seconds < 0) return "—";
  const min = Math.floor(seconds / 60);
  return `${min}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

/** Seconds from start to end, ticking every second while the call has no end yet. */
export function useElapsed(startIso: string, endIso: string | null, live: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [live]);
  const end = endIso ? new Date(endIso).getTime() : live ? now : null;
  return end === null ? null : Math.round((end - new Date(startIso).getTime()) / 1000);
}
