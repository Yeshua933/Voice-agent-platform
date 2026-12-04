// Dialog and Sheet (a dialog that slides from an edge), both on Radix Dialog for focus trapping,
// Escape to close and screen-reader labels.
import { cva, type VariantProps } from "class-variance-authority";
import { X } from "lucide-react";
import { Dialog as D } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

function Overlay({ className, ...props }: ComponentProps<typeof D.Overlay>) {
  return <D.Overlay className={cn("fixed inset-0 z-40 bg-overlay", className)} {...props} />;
}

export function DialogContent({
  className,
  children,
  closeLabel = "Close",
  hideClose = false,
  ...props
}: ComponentProps<typeof D.Content> & { closeLabel?: string; hideClose?: boolean }) {
  return (
    <D.Portal>
      <Overlay />
      <D.Content
        className={cn(
          "fixed left-1/2 top-1/2 z-50 grid max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-xl border border-border bg-surface p-5 shadow-lg",
          className,
        )}
        {...props}
      >
        {children}
        {!hideClose && (
          <D.Close className="absolute right-3 top-3 rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label={closeLabel}>
            <X className="size-4" />
          </D.Close>
        )}
      </D.Content>
    </D.Portal>
  );
}

const sheetVariants = cva("fixed z-50 flex flex-col gap-4 overflow-y-auto border-border bg-surface p-5 shadow-lg", {
  variants: {
    side: {
      right: "inset-y-0 right-0 h-full w-full max-w-md border-l",
      left: "inset-y-0 left-0 h-full w-72 border-r",
      bottom: "inset-x-0 bottom-0 max-h-[85dvh] rounded-t-xl border-t",
    },
  },
  defaultVariants: { side: "right" },
});

export function SheetContent({
  className,
  children,
  side,
  closeLabel = "Close",
  ...props
}: ComponentProps<typeof D.Content> & VariantProps<typeof sheetVariants> & { closeLabel?: string }) {
  return (
    <D.Portal>
      <Overlay />
      <D.Content className={cn(sheetVariants({ side }), className)} {...props}>
        {children}
        <D.Close className="absolute right-3 top-3 rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label={closeLabel}>
          <X className="size-4" />
        </D.Close>
      </D.Content>
    </D.Portal>
  );
}
export const Sheet = D.Root;
export const SheetTrigger = D.Trigger;

export function DialogTitle({ className, ...props }: ComponentProps<typeof D.Title>) {
  return <D.Title className={cn("text-base font-semibold", className)} {...props} />;
}
export function DialogDescription({ className, ...props }: ComponentProps<typeof D.Description>) {
  return <D.Description className={cn("text-sm text-muted-foreground", className)} {...props} />;
}
export function DialogFooter({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)} {...props} />;
}
