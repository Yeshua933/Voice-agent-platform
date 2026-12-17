import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Bell, Check, KeyRound, LogOut, Monitor, Moon, Sun } from "lucide-react";
import { useState } from "react";
import { getNotifications, setMyLanguage, setMyPassword } from "../../server/fns";
import { usageMessages } from "../../messages/usage";
import { useTheme, type ThemeChoice } from "../../lib/theme";
import { layoutMessages as m } from "../../messages/layout";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "../ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "../ui/dropdown-menu";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { toast } from "../ui/toaster";
import type { Shell } from "./types";
import { LOCALES, LOCALE_NAMES, currentLocale, type Locale } from "../../lib/i18n";

const themes: Array<{ value: ThemeChoice; label: string; icon: typeof Sun }> = [
  { value: "system", get label() { return m.theme.system; }, icon: Monitor },
  { value: "light", get label() { return m.theme.light; }, icon: Sun },
  { value: "dark", get label() { return m.theme.dark; }, icon: Moon },
];

export function UserMenu({ shell, onSignOut }: { shell: Shell; onSignOut: () => void }) {
  const theme = useTheme();
  const [pwOpen, setPwOpen] = useState(false);
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pwError, setPwError] = useState("");
  const [savingPw, setSavingPw] = useState(false);
  const role = shell.isPlatformAdmin ? m.platformAdminLong : shell.active ? m.roleAt(m.roles[shell.active.role] ?? shell.active.role, shell.active.name) : "";

  const savePw = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError("");
    if (pw.length < 8) return setPwError(m.password.tooShort);
    if (pw !== confirm) return setPwError(m.password.mismatch);
    setSavingPw(true);
    try {
      await setMyPassword({ data: { password: pw } });
      toast.success(m.password.saved);
      setPw("");
      setConfirm("");
      setPwOpen(false);
    } catch (err) {
      setPwError(err instanceof Error ? err.message : "Could not save password");
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <>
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
        <DropdownMenuItem onSelect={() => setPwOpen(true)} data-testid="change-password-item">
          <KeyRound aria-hidden />
          {m.password.menu}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onSignOut}>
          <LogOut aria-hidden />
          {m.signOut}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <Dialog open={pwOpen} onOpenChange={(o) => (setPwOpen(o), setPwError(""))}>
      <DialogContent className="max-w-sm">
        <DialogTitle>{m.password.title}</DialogTitle>
        <DialogDescription>{m.password.desc}</DialogDescription>
        <form onSubmit={savePw} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="my-new-pw">{m.password.label}</Label>
            <Input id="my-new-pw" type="password" autoComplete="new-password" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} className="w-full" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="my-confirm-pw">{m.password.confirm}</Label>
            <Input id="my-confirm-pw" type="password" autoComplete="new-password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} className="w-full" />
          </div>
          {pwError && (
            <p role="alert" className="text-sm text-live">
              {pwError}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setPwOpen(false)}>
              {m.password.cancel}
            </Button>
            <Button type="submit" disabled={savingPw}>
              {m.password.save}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
    </>
  );
}

/** Notifications: open cost alerts for platform staff who can see usage (B0); a short note otherwise. */
export function NotificationsMenu() {
  const query = useQuery({ queryKey: ["notifications"], queryFn: () => getNotifications(), refetchInterval: 60_000 });
  const alerts = query.data?.alerts ?? [];
  const usage = query.data?.usage ?? [];
  const count = alerts.length + usage.length;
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
        {usage.map((u) => (
          <DropdownMenuItem key={`u${u.id}`} asChild>
            <Link to="/usage" className="flex flex-col items-start gap-0.5" data-testid="usage-bell-item">
              <span className="text-sm">{usageMessages.bellText(u.kind)}</span>
            </Link>
          </DropdownMenuItem>
        ))}
        {alerts.length === 0 && usage.length === 0 ? (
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
