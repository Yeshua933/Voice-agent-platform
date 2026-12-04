import { Tooltip as T } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/utils";

export const TooltipProvider = T.Provider;

/** A short hint on hover or keyboard focus. Never put required information only in a tooltip. */
export function Tooltip({ content, children, side = "top", className }: { content: ReactNode; children: ReactNode; side?: ComponentProps<typeof T.Content>["side"]; className?: string }) {
  return (
    <T.Root delayDuration={300}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content side={side} sideOffset={4} className={cn("z-50 rounded-md bg-foreground px-2 py-1 text-xs text-background shadow-md", className)}>
          {content}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
