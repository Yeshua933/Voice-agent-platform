// Small status label. Tones pair a tinted background with same-hue text (AA contrast in both modes).
import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "../../lib/utils";

export const badgeVariants = cva("inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-xs font-medium", {
  variants: {
    tone: {
      neutral: "border-border bg-muted text-muted-foreground",
      info: "border-primary/25 bg-primary-soft text-primary",
      live: "border-live/25 bg-live/10 text-live",
      ok: "border-ok/25 bg-ok/10 text-ok",
      warn: "border-warn/25 bg-warn/10 text-warn",
      outline: "border-border text-foreground",
    },
  },
  defaultVariants: { tone: "outline" },
});

export function Badge({ className, tone, ...props }: HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
