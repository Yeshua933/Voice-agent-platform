import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Bell, Check, LogOut, Monitor, Moon, Sun } from "lucide-react";
import { getNotifications, setMyLanguage } from "../../server/fns";
import { usageMessages } from "../../messages/usage";
import { useTheme, type ThemeChoice } from "../../lib/theme";
import { layoutMessages as m } from "../../messages/layout";
import { Button } from "../ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "../ui/dropdown-menu";
import type { Shell } from "./types";
import { LOCALES, LOCALE_NAMES, currentLocale, type Locale } from "../../lib/i18n";

const themes: Array<{ value: ThemeChoice; label: string; icon: typeof Sun }> = [
  { value: "system", get label() { return m.theme.system; }, icon: Monitor },
  { value: "light", get label() { return m.theme.light; }, icon: Sun },
  { value: "dark", get label() { return m.theme.dark; }, icon: Moon },
];

export function UserMenu({ shell, onSignOut }: { shell: Shell; onSignOut: () => void }) {
  const theme = useTheme();
  const role = shell.isPlatformAdmin ? m.platformAdminLong : shell.active ? m.roleAt(m.roles[shell.active.role] ?? shell.active.role, shell.active.name) : "";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="inline-flex size-8 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground hover:ring-2 hover:ring-border"
        aria-label={m.account}
        data-testid="user-menu"
      >
        {shell.email.slice(0, 2).toUpperCase()}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="truncate text-sm font-medium text-foreground">{shell.email}</span>
          <span className="truncate font-normal">{role}</span>
          {shell.isPlatformAdmin && (
            <span className="sr-only" data-testid="admin-badge">
              {m.platformAdmin}
            </span>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{m.theme.label}</DropdownMenuLabel>
        {themes.map((t) => (
          <DropdownMenuItem key={t.value} onSelect={(e) => (e.preventDefault(), theme.set(t.value))}>
            <t.icon aria-hidden />
            <span className="flex-1">{t.label}</span>
            {theme.choice === t.value && <Check className="!text-primary" aria-label="selected" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{m.language.label}</DropdownMenuLabel>
        {/* B9: the person's own language; "Automatic" follows their business, then its country. */}
        {([null, ...LOCALES] as Array<Locale | null>).map((l) => (
          <DropdownMenuItem
            key={l ?? "auto"}
            data-testid={`language-${l ?? "auto"}`}
            onSelect={async (e) => {
              e.preventDefault();
              await setMyLanguage({ data: { locale: l } });
              window.location.reload();
            }}
          >
            <span className="flex-1">{l ? LOCALE_NAMES[l] : m.language.auto(LOCALE_NAMES[currentLocale()])}</span>
            {shell.personLocale === l && <Check className="!text-primary" aria-label="selected" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onSignOut}>
          <LogOut aria-hidden />
          {m.signOut}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Notifications: open cost alerts for platform staff who can see usage (B0); a short note otherwise. */
export function NotificationsMenu() {
  const query = useQuery({ queryKey: ["notifications"], queryFn: () => getNotifications(), refetchInterval: 60_000 });
  const alerts = query.data?.alerts ?? [];
  const usage = query.data?.usage ?? [];
  const knowledge = query.data?.knowledge ?? 0;
  const count = alerts.length + usage.length + (knowledge > 0 ? 1 : 0);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={count ? `${m.notifications.button}: ${count}` : m.notifications.button} className="relative" data-testid="notifications">
          <Bell />
          {count > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-live text-[10px] font-semibold text-white" data-testid="notification-count">
              {count}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-1">
        {knowledge > 0 && (
          <DropdownMenuItem asChild>
            <Link to="/context/questions" className="flex flex-col items-start gap-0.5" data-testid="knowledge-bell-item">
              <span className="text-sm">{m.notifications.knowledge(knowledge)}</span>
            </Link>
          </DropdownMenuItem>
        )}
        {usage.map((u) => (
          <DropdownMenuItem key={`u${u.id}`} asChild>
            <Link to="/usage" className="flex flex-col items-start gap-0.5" data-testid="usage-bell-item">
              <span className="text-sm">{usageMessages.bellText(u.kind)}</span>
            </Link>
          </DropdownMenuItem>
        ))}
        {alerts.length === 0 && usage.length === 0 && knowledge === 0 ? (
          <div className="p-2">
            <p className="text-sm font-medium">{m.notifications.empty}</p>
            <p className="mt-1 text-sm text-muted-foreground">{m.notifications.soon}</p>
          </div>
        ) : alerts.length === 0 ? null : (
          <>
            <DropdownMenuLabel>{m.notifications.costAlerts}</DropdownMenuLabel>
            {alerts.map((a) => (
              <DropdownMenuItem key={a.id} asChild>
                <Link to="/console/cost-guard" className="flex flex-col items-start gap-0.5">
                  <span className="text-sm">{m.notifications.alert(a.kind, a.thresholdPct)}</span>
                  <span className="text-xs text-muted-foreground">{a.period}</span>
                </Link>
              </DropdownMenuItem>
            ))}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
