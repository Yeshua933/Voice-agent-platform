import { cn } from "../lib/utils";

/** Score colour: 80+ good, 60–79 middling, below 60 poor. Always paired with the number. */
export function scoreClass(score: number) {
  return score >= 80 ? "border-ok/25 bg-ok/10 text-ok" : score >= 60 ? "border-warn/25 bg-warn/10 text-warn" : "border-live/25 bg-live/10 text-live";
}

export function ScoreBadge({ score, className }: { score: number; className?: string }) {
  return (
    <span className={cn("inline-flex min-w-8 items-center justify-center rounded-md border px-1.5 py-0.5 text-xs font-semibold tabular-nums", scoreClass(score), className)} data-testid="score-badge">
      {score}
    </span>
  );
}

/** 1–5 rating as five small bars, with the number for screen readers and colour-blind users. */
export function RatingBars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} of 5`} title={`${rating} of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={cn("h-2.5 w-1.5 rounded-sm", i <= rating ? (rating >= 4 ? "bg-ok" : rating === 3 ? "bg-warn" : "bg-live") : "bg-muted")} />
      ))}
      <span className="ml-1 text-xs tabular-nums text-muted-foreground">{rating}/5</span>
    </span>
  );
}

/** Tiny bar chart of the cost of each agent turn: later turns re-read more conversation. */
export function Sparkline({ values, label }: { values: number[]; label: string }) {
  if (values.length < 2) return null;
  const max = Math.max(...values);
  const w = 6;
  const gap = 2;
  const h = 24;
  return (
    <svg width={values.length * (w + gap)} height={h} role="img" aria-label={label} className="text-primary" data-testid="cost-sparkline">
      <title>{label}</title>
      {values.map((v, i) => {
        const bh = Math.max(2, (v / max) * h);
        return <rect key={i} x={i * (w + gap)} y={h - bh} width={w} height={bh} rx={1} fill="currentColor" />;
      })}
    </svg>
  );
}
