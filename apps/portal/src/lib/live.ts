import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

/**
 * One business-wide event stream per page (/api/live): when any call changes, refresh the
 * call lists, the follow-up board and that call's details. Lines do not refresh lists.
 */
export function useLiveInvalidation() {
  const queryClient = useQueryClient();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refreshLists = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: ["calls"] });
        void queryClient.invalidateQueries({ queryKey: ["follow-ups"] });
      }, 250);
    };
    const source = new EventSource("/api/live");
    source.addEventListener("call", (e) => {
      const { callId, kind } = JSON.parse((e as MessageEvent).data) as { callId: string; kind: string };
      if (kind !== "line") refreshLists();
      void queryClient.invalidateQueries({ queryKey: ["call", callId] });
    });
    source.addEventListener("resync", () => void queryClient.invalidateQueries());
    source.onopen = refreshLists; // catch up after a reconnect
    return () => {
      clearTimeout(timer);
      source.close();
    };
  }, [queryClient]);
}
