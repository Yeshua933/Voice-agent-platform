import { Link } from "@tanstack/react-router";
import { ArrowLeft, Check, ChevronsUpDown, PanelLeftClose, PanelLeftOpen, ShieldCheck } from "lucide-react";
import { cn } from "../../lib/utils";
import { layoutMessages as m } from "../../messages/layout";
import type { Shell } from "./types";
import { visibleConsoleGroups, visibleGroups } from "./nav";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "../ui/dropdown-menu";
import { Tooltip } from "../ui/tooltip";

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

export function BusinessAvatar({ name, className, logoKey, tenantId }: { name: string; className?: string; logoKey?: string | null; tenantId?: string }) {
  if (logoKey && tenantId) {
    return <img src={`/api/branding/logo?t=${encodeURIComponent(tenantId)}&v=${encodeURIComponent(logoKey)}`} alt="" className={cn("size-7 shrink-0 rounded-md bg-surface object-contain", className)} data-testid="business-logo" />;
  }
  return (
    <span className={cn("inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-foreground", className)} aria-hidden>
      {initials(name) || "?"}
    </span>
  );
}

function BusinessSwitcher({ shell, collapsed, onSwitch }: { shell: Shell; collapsed: boolean; onSwitch: (tenantId: string) => void }) {
  const active = shell.active;
  const label = active?.name ?? m.chooseBusiness;
  const body = (
    <>
      <BusinessAvatar name={active?.name ?? "?"} logoKey={shell.chrome.logoKey} tenantId={active?.tenantId} />
      {!collapsed && (
        <span className="flex min-w-0 flex-1 flex-col text-left">
          <span className="truncate text-sm font-medium">{label}</span>
          {active && <span className="truncate text-xs text-muted-foreground">{shell.viewingAsAdmin ? m.platformAdminLong : (m.roles[active.role] ?? active.role)}</span>}
        </span>
      )}
    </>
  );
  if (shell.memberships.length <= 1) {
    return (
      <div className="flex items-center gap-2 rounded-md p-1.5" data-testid="business-name" title={label}>
        {body}
      </div>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex w-full items-center gap-2 rounded-md p-1.5 hover:bg-accent" data-testid="business-switcher" aria-label={m.switchBusiness}>
        {body}
        {!collapsed && <ChevronsUpDown className="size-4 text-muted-foreground" />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>{m.yourBusinesses}</DropdownMenuLabel>
        {shell.memberships.map((b) => (
          <DropdownMenuItem key={b.tenantId} onSelect={() => onSwitch(b.tenantId)}>
            <BusinessAvatar name={b.name} className="size-6" />
            <span className="flex-1 truncate">{b.name}</span>
            {b.tenantId === active?.tenantId && <Check className="!text-primary" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Sidebar body: business switcher, then grouped navigation. Used on desktop and in the phone menu. */
export function SidebarContent({
  shell,
  collapsed = false,
  onSwitch,
  onNavigate,
  onToggle,
  console: inConsole = false,
}: {
  shell: Shell;
  /** Show the admin console's navigation instead of the business's. */
  console?: boolean;
  collapsed?: boolean;
  onSwitch: (tenantId: string) => void;
  onNavigate?: () => void;
  onToggle?: () => void;
}) {
  const groups = inConsole ? visibleConsoleGroups(shell) : visibleGroups(shell);
  return (
    <div className="flex h-full flex-col gap-2 p-2">
      {inConsole ? (
        <div className="flex items-center gap-2 rounded-md p-1.5" data-testid="console-header">
          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-foreground text-background" aria-hidden>
            <ShieldCheck className="size-4" />
          </span>
          {!collapsed && (
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium">{m.console.title}</span>
              <span className="truncate text-xs text-muted-foreground">{shell.platformRole ? m.roles[shell.platformRole] : ""}</span>
            </span>
          )}
        </div>
      ) : (
        <BusinessSwitcher shell={shell} collapsed={collapsed} onSwitch={onSwitch} />
      )}
      <nav aria-label="Main" className="flex flex-1 flex-col gap-4 overflow-y-auto pt-2">
        {groups.map((g) => (
          <div key={g.label} className="flex flex-col gap-0.5">
            {!collapsed && <p className="px-2 pb-1 text-xs font-medium text-muted-foreground">{g.label}</p>}
            {g.items.map((item) => {
              const link = (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={onNavigate}
                  className={cn(
                    "flex h-8 items-center gap-2 rounded-md px-2 text-sm text-foreground/80 transition-colors hover:bg-accent hover:text-foreground [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground",
                    collapsed && "justify-center px-0",
                  )}
                  activeProps={{ className: "!bg-primary-soft !text-primary font-medium [&_svg]:!text-primary", "aria-current": "page" }}
                  aria-label={collapsed ? item.label : undefined}
                >
                  <item.icon aria-hidden />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
              return collapsed ? (
                <Tooltip key={item.to} content={item.label} side="right">
                  {link}
                </Tooltip>
              ) : (
                link
              );
            })}
          </div>
        ))}
      </nav>
      {inConsole && shell.active && (
        <Link
          to="/calls"
          onClick={onNavigate}
          className={cn("flex h-8 items-center gap-2 rounded-md px-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground", collapsed && "justify-center px-0")}
          aria-label={collapsed ? m.console.back : undefined}
        >
          <ArrowLeft className="size-4" />
          {!collapsed && <span className="truncate">{m.console.back}</span>}
        </Link>
      )}
      {onToggle && (
        <button
          type="button"
          onClick={onToggle}
          className={cn("flex h-8 items-center gap-2 rounded-md px-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground", collapsed && "justify-center px-0")}
          aria-label={collapsed ? m.expand : m.collapse}
        >
          {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          {!collapsed && <span>{m.collapse}</span>}
        </button>
      )}
    </div>
  );
}
