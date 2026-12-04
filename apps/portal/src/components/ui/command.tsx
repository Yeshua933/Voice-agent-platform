// Command palette building blocks (cmdk). The Ctrl+K search in the app shell (P2) is built on these.
import { Command as C } from "cmdk";
import { Search } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

export function Command({ className, ...props }: ComponentProps<typeof C>) {
  return <C className={cn("flex h-full w-full flex-col overflow-hidden rounded-xl bg-surface text-sm", className)} {...props} />;
}
export function CommandInput({ className, ...props }: ComponentProps<typeof C.Input>) {
  return (
    <div className="flex items-center gap-2 border-b border-border px-3">
      <Search className="size-4 text-muted-foreground" aria-hidden />
      <C.Input className={cn("h-11 w-full bg-transparent outline-none placeholder:text-muted-foreground", className)} {...props} />
    </div>
  );
}
export function CommandList({ className, ...props }: ComponentProps<typeof C.List>) {
  return <C.List className={cn("max-h-80 overflow-y-auto p-1", className)} {...props} />;
}
export function CommandEmpty(props: ComponentProps<typeof C.Empty>) {
  return <C.Empty className="py-6 text-center text-muted-foreground" {...props} />;
}
export function CommandGroup({ className, ...props }: ComponentProps<typeof C.Group>) {
  return <C.Group className={cn("[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-muted-foreground", className)} {...props} />;
}
export function CommandItem({ className, ...props }: ComponentProps<typeof C.Item>) {
  return <C.Item className={cn("flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 data-[selected=true]:bg-accent [&_svg]:size-4 [&_svg]:text-muted-foreground", className)} {...props} />;
}
