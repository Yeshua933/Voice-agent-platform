// Record page pattern (P5): a header with the key facts and actions, tabs for the record's
// parts, and a side panel with details. On a phone the side panel opens as a sheet from a
// "Details" button. Fills the height below the top bar so tab content can scroll on its own.
import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { DialogTitle, Sheet, SheetContent } from "../ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "../ui/tabs";

export function RecordHeader({ back, title, facts, actions, status }: { back?: ReactNode; title: ReactNode; facts?: ReactNode; actions?: ReactNode; status?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-2 pb-3">
      {back}
      <h1 className="text-lg font-semibold tabular-nums">{title}</h1>
      {facts && <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">{facts}</div>}
      <div className="ml-auto flex items-center gap-2">
        {status}
        {actions}
      </div>
    </header>
  );
}

export interface RecordTab {
  value: string;
  label: string;
  count?: number;
}

export function RecordLayout({
  header,
  tabs,
  tab,
  onTabChange,
  children,
  aside,
  asideTitle,
  detailsOpen,
  onDetailsOpenChange,
  detailsButton,
  closeLabel,
}: {
  header: ReactNode;
  tabs: RecordTab[];
  tab: string;
  onTabChange: (value: string) => void;
  /** The active tab's content (rendered by the page so it can keep state across tabs). */
  children: ReactNode;
  aside: ReactNode;
  asideTitle: string;
  detailsOpen: boolean;
  onDetailsOpenChange: (open: boolean) => void;
  detailsButton: string;
  closeLabel: string;
}) {
  return (
    <div className="flex h-[calc(100dvh-5.5rem)] min-h-0 flex-col">
      {header}
      <div className="flex min-h-0 flex-1 gap-6">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex items-end gap-2">
            <Tabs value={tab} onValueChange={onTabChange} className="min-w-0 flex-1">
              <TabsList>
                {tabs.map((t) => (
                  <TabsTrigger key={t.value} value={t.value}>
                    {t.label}
                    {t.count !== undefined && <span className="ml-1.5 rounded bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{t.count}</span>}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <Button variant="secondary" size="sm" className="mb-1.5 lg:hidden" onClick={() => onDetailsOpenChange(true)}>
              {detailsButton}
            </Button>
          </div>
          <div className="min-h-0 flex-1">{children}</div>
        </div>
        <aside className="hidden w-80 shrink-0 overflow-y-auto rounded-lg border border-border bg-surface p-4 lg:block" aria-label={asideTitle}>
          {aside}
        </aside>
      </div>
      <Sheet open={detailsOpen} onOpenChange={onDetailsOpenChange}>
        <SheetContent side="bottom" className="lg:hidden" aria-describedby={undefined} closeLabel={closeLabel}>
          <DialogTitle>{asideTitle}</DialogTitle>
          {aside}
        </SheetContent>
      </Sheet>
    </div>
  );
}

/** A labelled section inside the side panel. */
export function AsideSection({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("space-y-2 border-b border-border pb-4 last:border-0 last:pb-0 [&+&]:pt-4", className)}>
      <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}
