// Settings page pattern (P7): a sub-navigation of settings pages, then sections that each
// have a title, a one-line explanation, their fields and their own save button.
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { cn } from "../../lib/utils";

export function SettingsLayout({ title, intro, items, children }: { title: string; intro?: string; items: Array<{ to: string; label: string }>; children: ReactNode }) {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">{title}</h1>
        {intro && <p className="mt-1 text-sm text-muted-foreground">{intro}</p>}
      </div>
      <div className="flex flex-col gap-6 md:flex-row">
        <nav className="-mx-1 flex gap-1 overflow-x-auto md:mx-0 md:w-48 md:shrink-0 md:flex-col" aria-label={title}>
          {items.map((i) => (
            <Link
              key={i.to}
              to={i.to}
              className="whitespace-nowrap rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
              activeProps={{ className: "!bg-primary-soft !text-primary font-medium", "aria-current": "page" }}
            >
              {i.label}
            </Link>
          ))}
        </nav>
        <div className="min-w-0 max-w-3xl flex-1 space-y-6">{children}</div>
      </div>
    </div>
  );
}

export function SettingsSection({ title, description, children, footer, className, testId }: { title: string; description?: string; children: ReactNode; footer?: ReactNode; className?: string; testId?: string }) {
  return (
    <section className={cn("overflow-hidden rounded-lg border border-border bg-surface shadow-sm", className)} data-testid={testId}>
      <div className="space-y-1 p-5">
        <h2 className="text-base font-semibold">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      <div className="px-5 pb-5">{children}</div>
      {footer && <div className="flex items-center justify-end gap-3 border-t border-border bg-canvas px-5 py-3">{footer}</div>}
    </section>
  );
}
