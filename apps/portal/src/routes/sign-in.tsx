import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { CheckCircle2, MailCheck, PhoneCall } from "lucide-react";
import { useState } from "react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { signInMessages as m } from "../messages/sign-in";
import { getShell } from "../server/fns";

export const Route = createFileRoute("/sign-in")({
  validateSearch: (s: Record<string, unknown>): { error?: string } =>
    typeof s.error === "string" ? { error: s.error } : {},
  beforeLoad: async () => {
    if (await getShell()) throw redirect({ to: "/calls" });
  },
  component: SignIn,
});

/** Sign-in (P11): the product on the left (wide screens only), the form on the right. */
function SignIn() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="hidden flex-col justify-between bg-foreground p-10 text-background lg:flex" aria-hidden>
        <div className="flex items-center gap-2 text-lg font-semibold">
          <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <PhoneCall className="size-4" />
          </span>
          {m.product}
        </div>
        <div className="max-w-md space-y-6">
          <p className="text-2xl font-semibold leading-snug">{m.tagline}</p>
          <ul className="space-y-3 text-sm opacity-80">
            {m.points.map((p) => (
              <li key={p} className="flex items-center gap-2">
                <CheckCircle2 className="size-4" />
                {p}
              </li>
            ))}
          </ul>
        </div>
        <span />
      </aside>
      <main className="flex items-center justify-center bg-canvas px-4 py-12">
        <div className="w-full max-w-sm space-y-6">
          <div className="space-y-1.5">
            <div className="mb-6 flex items-center gap-2 text-base font-semibold lg:hidden">
              <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <PhoneCall className="size-4" aria-hidden />
              </span>
              {m.product}
            </div>
            <h1 className="text-2xl font-semibold">{m.title}</h1>
            <p className="text-sm text-muted-foreground">{m.subtitle}</p>
          </div>
          <div className="space-y-5 rounded-xl border border-border bg-surface p-6 shadow-sm">
            <MagicLinkForm />
            {import.meta.env.DEV && (
              <>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="h-px flex-1 bg-border" />
                  {m.orLink}
                  <span className="h-px flex-1 bg-border" />
                </div>
                <PasswordForm />
              </>
            )}
          </div>
          <p className="text-center text-sm text-muted-foreground">
            {m.noAccount}{" "}
            <Link to="/sign-up" search={{ code: undefined }} className="font-medium text-primary hover:underline">
              {m.signUp}
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}

/** Development only: email + password for the seeded users (see SEED_OWNER_PASSWORD in .env.example). */
function PasswordForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    const res = await fetch("/api/auth/sign-in/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    setBusy(false);
    if (res.ok) window.location.assign("/calls");
    else setError(m.wrongPassword);
  };
  return (
    <form onSubmit={submit} className="space-y-3" data-testid="password-form">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">{m.password}</span>
        <Badge tone="warn">{m.dev}</Badge>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pw-email">{m.email}</Label>
        <Input id="pw-email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full" placeholder={m.emailPlaceholder} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pw-password">{m.password}</Label>
        <Input id="pw-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full" />
      </div>
      <Button type="submit" variant="secondary" className="w-full" disabled={busy}>
        {m.signIn}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-live">
          {error}
        </p>
      )}
      <p className="text-xs text-muted-foreground">{m.devPasswordNote}</p>
    </form>
  );
}

function MagicLinkForm() {
  const { error: linkError } = Route.useSearch();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(linkError === "new_user_signup_disabled" ? m.noAccess : linkError ? m.invalidLink : "");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    const res = await fetch("/api/auth/sign-in/magic-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, callbackURL: "/calls", errorCallbackURL: "/sign-in" }),
    });
    setBusy(false);
    if (res.ok) setSent(true);
    else setError(m.failed);
  };
  if (sent) {
    return (
      <div className="flex gap-3 rounded-md bg-primary-soft p-3 text-sm" role="status">
        <MailCheck className="size-5 shrink-0 text-primary" aria-hidden />
        <div className="space-y-1">
          <p>{m.sent}</p>
          {import.meta.env.DEV && <p className="text-xs text-muted-foreground">{m.devHint}</p>}
        </div>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="link-email">{m.email}</Label>
        <Input id="link-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full" placeholder={m.emailPlaceholder} />
      </div>
      <Button type="submit" className="w-full" disabled={busy}>
        {m.send}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-live">
          {error}
        </p>
      )}
    </form>
  );
}
