// Visible text for the call history screen (gate D2).
export const callsMessages = {
  title: "Calls",
  filters: { status: "Status", from: "From", to: "To", search: "Search", searchPlaceholder: "Topic or last 4 digits", clear: "Clear" },
  status: {
    all: "All",
    ringing: "Ringing",
    live: "Live",
    ended: "Ended",
    failed: "Failed",
    abandoned: "Abandoned",
  } as Record<string, string>,
  columns: { started: "Started", caller: "Caller", status: "Status", duration: "Duration", topic: "Topic" },
  unknownCaller: "Unknown",
  noTopic: "—",
  empty: "No calls match these filters.",
  loading: "Loading calls…",
  count: (n: number) => (n === 1 ? "1 call" : `${n} calls`),
};
