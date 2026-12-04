// Visible text for a business's Usage page (billing plan B2). Minutes only, never money.
export const usageMessages = {
  title: "Usage",
  intro: "Minutes your agent spent on calls this billing period. Only calls that ended normally count, each rounded up to the started minute.",
  period: (from: string, to: string) => `Billing period: ${from} – ${to}`,
  used: "Minutes used",
  of: (n: number) => `of ${n.toLocaleString()} included`,
  calls: (n: number) => (n === 1 ? "1 call" : `${n.toLocaleString()} calls`),
  extra: "Extra minutes",
  extraOf: (n: number) => (n === 0 ? "Extra minutes are off: none will be charged" : `of your limit of ${n.toLocaleString()} a month`),
  extraNone: "None so far",
  byDay: "Minutes by day",
  noCalls: "No calls yet this period.",
  notices: {
    included_80: "You have used 80% of the minutes included in your plan this period.",
    included_100: "You have used all the minutes included in your plan. Extra minutes now count toward your monthly limit.",
    extra_80: "You have used 80% of your limit on extra minutes. When it is reached, no more minutes are charged this month.",
  } as Record<string, string>,
  bell: {
    included_80: "80% of your included minutes used",
    included_100: "All included minutes used",
    extra_80: "80% of your extra-minutes limit used",
  } as Record<string, string>,
  /** A notice's text, including a held day ("usage_held:2026-12-04", billing plan B6). */
  notice(kind: string): string {
    const held = kind.match(/^usage_held:(.+)$/);
    if (held) return `Usage on ${held[1]} was much higher than usual, so it is on hold for review and not charged. We'll let you know what we decide.`;
    return usageMessages.notices[kind] ?? kind;
  },
  bellText(kind: string): string {
    const held = kind.match(/^usage_held:(.+)$/);
    if (held) return `Unusual usage on ${held[1]} held for review (not charged)`;
    return usageMessages.bell[kind] ?? kind;
  },
};
