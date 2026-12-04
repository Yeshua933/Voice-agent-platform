// Toasts: short confirmations ("Saved") and errors. Call toast("…") from sonner anywhere.
import { Toaster as Sonner } from "sonner";

export { toast } from "sonner";

export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      toastOptions={{ classNames: { toast: "!rounded-lg !border !border-border !bg-surface !text-foreground !shadow-md", description: "!text-muted-foreground" } }}
    />
  );
}
