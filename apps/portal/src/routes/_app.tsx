import { useQueryClient } from "@tanstack/react-query";
import { Link, Outlet, createFileRoute, redirect, useLocation, useRouter } from "@tanstack/react-router";
import { ChevronRight, Menu, Search, Sparkles } from "lucide-react";
import { Fragment, useCallback, useEffect, useState } from "react";
import { AssistantDrawer, useAssistantShortcut } from "../components/assistant/assistant-drawer";
import { CommandMenu, useCommandShortcut } from "../components/shell/command-menu";
import { canAny, crumbsFor, homeFor } from "../components/shell/nav";
import { BrandStyle } from "../components/shell/branding";
import { SidebarContent } from "../components/shell/sidebar";
import { NotificationsMenu, UserMenu } from "../components/shell/user-menu";
import { Button } from "../components/ui/button";
import { DialogTitle, Sheet, SheetContent } from "../components/ui/dialog";
import { AssistantScreenProvider } from "../lib/assistant-context";
import { formatMxn } from "../lib/money";
import { cn } from "../lib/utils";
import { assistantMessages as am } from "../messages/assistant";
import { layoutMessages as m } from "../messages/layout";
import { getShell, setActiveBusiness, setMyLanguage, stopViewingAs } from "../server/fns";
import { currentLocale, fmt, type Locale } from "../lib/i18n";

/** Signed-in layout: sidebar, top bar with search and account menu, and the page. */
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location }) => {
    const shell = await getShell();
    if (!shell) throw redirect({ to: "/sign-in" });
    // A platform admin who has not chosen a business to view starts at the admin overview.
    const platformPath = location.pathname.startsWith("/console") || location.pathname.startsWith("/admin");
    if (shell.isPlatformAdmin && !shell.active && !platformPath) throw redirect({ to: "/console/businesses" });
    // The default landing page is Calls; a role without it (Staff) lands on its first page instead.
    if (location.pathname === "/calls" && !canAny(shell, ["calls:read"])) {
      const home = homeFor(shell);
      if (home && home !== "/calls") throw redirect({ to: home });
    }
    return { shell };
  },
  component: AppLayout,
});

const COLLAPSE_KEY = "vap-sidebar-collapsed";

function AppLayout() {
  const { shell } = Route.useRouteContext();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  useCommandShortcut(useCallback((fn) => setSearchOpen(fn), []));
  useAssistantShortcut(
    useCallback(() => setAssistantOpen((o) => !o), []),
    shell.assistant.enabled,
  );

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1");
    } catch {}
  }, []);
  const toggleCollapsed = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      } catch {}
      return !c;
    });
  };

  const switchBusiness = async (tenantId: string) => {
    setMobileOpen(false);
    await setActiveBusiness({ data: { tenantId } });
    queryClient.clear();
    await router.invalidate();
  };
  const stopViewing = async () => {
    await stopViewingAs();
    queryClient.clear();
    await router.navigate({ to: "/console/businesses" });
    await router.invalidate();
  };
  const signOut = async () => {
    await fetch("/api/auth/sign-out", { method: "POST" });
    queryClient.clear();
    await router.navigate({ to: "/sign-in" });
  };
  const switchLocale = async (locale: Locale) => {
    if (locale === currentLocale() && shell.personLocale === locale) return;
    await setMyLanguage({ data: { locale } });
    window.location.reload();
  };

  const crumbs = crumbsFor(pathname);
  const inConsole = pathname.startsWith("/console");
  // B9: the page is rendered in one language. If the shell now resolves another (a different
  // business, or a new choice), load the page again in that language.
  useEffect(() => {
    if (!shell.locale || shell.locale === currentLocale()) return;
    // At most one reload per language, so a mismatch can never loop.
    try {
      if (sessionStorage.getItem("vap_locale_reload") === shell.locale) return;
      sessionStorage.setItem("vap_locale_reload", shell.locale);
    } catch {
      return;
    }
    window.location.reload();
  }, [shell.locale]);
  // Billing state (B7): the banner shows the next thing a business must know about its plan.
  const canBilling = canAny(shell, ["billing:read"]);
  const b = shell.chrome.billing;
  const day = (iso: string) => fmt.date(iso, "long");
  const billingNote = !b
    ? null
    : b.graceEndsAt
      ? m.billingBanner.pastDue(day(b.graceEndsAt))
      : b.trialEndsAt && canBilling
        ? m.billingBanner.trial(day(b.trialEndsAt))
        : b.priceChange && canBilling
          ? m.billingBanner.priceChange(formatMxn(b.priceChange.amountMxn), day(b.priceChange.at))
          : null;

  return (
    <AssistantScreenProvider>
      <div className="flex min-h-dvh bg-background">
      {shell.chrome.accent && !inConsole && <BrandStyle accent={shell.chrome.accent} />}
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:shadow-md">
        {m.skipToContent}
      </a>
      <aside
        className={cn("sticky top-0 hidden h-dvh shrink-0 border-r border-border bg-canvas transition-[width] lg:block", collapsed ? "w-14" : "w-60")}
        aria-label={m.menu}
      >
        <SidebarContent shell={shell} console={inConsole} collapsed={collapsed} onSwitch={(id) => void switchBusiness(id)} onToggle={toggleCollapsed} />
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 bg-canvas p-0" aria-describedby={undefined} closeLabel={m.menu}>
          <DialogTitle className="sr-only">{m.menu}</DialogTitle>
          <SidebarContent shell={shell} console={inConsole} onSwitch={(id) => void switchBusiness(id)} onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background/95 px-3 backdrop-blur lg:px-6">
          <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label={m.openMenu}>
            <Menu />
          </Button>
          <nav aria-label={m.breadcrumb} className="flex min-w-0 items-center gap-1 text-sm">
            {crumbs.map((c, i) => (
              <Fragment key={c.label}>
                {i > 0 && <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
                {c.to ? (
                  <Link to={c.to} className="truncate text-muted-foreground hover:text-foreground">
                    {c.label}
                  </Link>
                ) : (
                  <span className="truncate font-medium" aria-current="page">
                    {c.label}
                  </span>
                )}
              </Fragment>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-8 items-center gap-2 rounded-md border border-input bg-surface px-2.5 text-sm text-muted-foreground shadow-sm hover:bg-accent sm:w-64"
              aria-label={m.search.button}
              data-testid="search-button"
            >
              <Search className="size-4" aria-hidden />
              <span className="hidden flex-1 text-left sm:inline">{m.search.button}…</span>
              <kbd className="hidden rounded border border-border bg-muted px-1.5 font-sans text-[11px] sm:inline">Ctrl K</kbd>
            </button>
            {shell.assistant.enabled && (
              <button
                type="button"
                onClick={() => setAssistantOpen((o) => !o)}
                className={cn(
                  "flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-sm shadow-sm transition-colors",
                  assistantOpen
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-input bg-surface text-foreground hover:bg-accent",
                )}
                aria-label={am.button}
                aria-expanded={assistantOpen}
                data-testid="assistant-trigger"
              >
                <Sparkles className="size-3.5" aria-hidden />
                <span className="hidden md:inline">{am.button}</span>
                <kbd className={cn("hidden rounded border px-1 font-sans text-[10px] lg:inline", assistantOpen ? "border-primary-foreground/30 bg-primary-foreground/15" : "border-border bg-muted text-muted-foreground")}>
                  {am.shortcut}
                </kbd>
              </button>
            )}
            <div
              className="inline-flex h-8 items-center rounded-md border border-input bg-surface p-0.5 text-xs font-medium"
              role="group"
              aria-label={m.language.label}
              data-testid="header-language-switch"
            >
              {(["en-US", "es-MX"] as const).map((loc) => {
                const active = currentLocale() === loc;
                return (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => void switchLocale(loc)}
                    className={cn(
                      "rounded px-2 py-1 transition-colors",
                      active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                    )}
                    aria-pressed={active}
                    data-testid={`header-lang-${loc}`}
                  >
                    {loc === "es-MX" ? "ES" : "EN"}
                  </button>
                );
              })}
            </div>
            <NotificationsMenu />
            <UserMenu shell={shell} onSignOut={() => void signOut()} />
          </div>
        </header>

        {shell.chrome.suspended && shell.active && !inConsole && (
          <div className="border-b border-live/30 bg-live/10 px-4 py-2 text-sm text-live lg:px-6" role="status" data-testid="suspended-banner">
            {shell.chrome.billingSuspension ? m.billingBanner.suspended(shell.active.name, shell.chrome.billingSuspension) : m.suspended(shell.active.name)}
            {shell.chrome.billingSuspension && canBilling && <BillingLink />}
          </div>
        )}
        {!shell.chrome.suspended && billingNote && shell.active && !inConsole && (
          <div className="border-b border-warn/30 bg-warn/10 px-4 py-2 text-sm text-warn lg:px-6" role="status" data-testid="billing-banner">
            {billingNote}
            {canBilling && <BillingLink />}
          </div>
        )}
        {shell.viewingAsAdmin && shell.active && !inConsole && (
          <div className="border-b border-warn/30 bg-warn/10 px-4 py-2 text-sm lg:px-6" role="status" data-testid="view-as-banner">
            <div className="flex flex-wrap items-center gap-2">
              <span>{shell.platformRole === "partner" ? m.viewingAsPartner(shell.active.name) : m.viewingAs(shell.active.name)}</span>
              <Button size="sm" variant="outline" onClick={() => void stopViewing()}>
                {m.stopViewing}
              </Button>
            </div>
          </div>
        )}

        <main id="main" tabIndex={-1} className="mx-auto w-full min-w-0 max-w-7xl flex-1 px-4 py-4 outline-none lg:px-6">
          <Outlet />
        </main>
      </div>

      <CommandMenu shell={shell} open={searchOpen} onOpenChange={setSearchOpen} />
      {shell.assistant.enabled && <AssistantDrawer shell={shell} open={assistantOpen} onOpenChange={setAssistantOpen} />}
    </div>
    </AssistantScreenProvider>
  );
}

function BillingLink() {
  return (
    <Link to="/settings/billing" className="ml-2 font-medium underline underline-offset-2">
      {m.billingBanner.action}
    </Link>
  );
}
