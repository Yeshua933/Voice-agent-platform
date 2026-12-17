import { Link, createFileRoute } from "@tanstack/react-router";
import { PhoneCall } from "lucide-react";
import { useState } from "react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { signInMessages as m } from "../messages/sign-in";

export const Route = createFileRoute("/reset-password")({
  validateSearch: (s: Record<string, unknown>): { token?: string; error?: string } => ({
    ...(typeof s.token === "string" ? { token: s.token } : {}),
    ...(typeof s.error === "string" ? { error: s.error } : {}),
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const { token, error: tokenError } = Route.useSearch();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password.length < 8) {
      setError(m.passwordTooShort);
      return;
    }
    if (password !== confirm) {
      setError(m.passwordMismatch);
      return;
    }
    setBusy(true);
    const res = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ newPassword: password, token }),
    });
    setBusy(false);
    if (res.ok) window.location.assign("/sign-in?reset=1");
    else setError(m.resetFailed);
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-1.5">
          <div className="mb-6 flex items-center gap-2 text-base font-semibold">
            <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <PhoneCall className="size-4" aria-hidden />
            </span>
            {m.product}
          </div>
          <h1 className="text-2xl font-semibold">{m.resetTitle}</h1>
          <p className="text-sm text-muted-foreground">{m.resetSubtitle}</p>
        </div>

        <div className="space-y-4 rounded-xl border border-border bg-surface p-6 shadow-sm">
          {!token || tokenError ? (
            <div className="space-y-3">
              <p role="alert" className="text-sm text-live">
                {m.resetInvalid}
              </p>
              <Link to="/sign-in" className="inline-block text-sm font-medium text-primary hover:underline">
                {m.resetBack}
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-3" data-testid="reset-password-form">
              <div className="space-y-1.5">
                <Label htmlFor="new-pw">{m.newPassword}</Label>
                <Input id="new-pw" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className="w-full" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="confirm-pw">{m.confirmPassword}</Label>
                <Input id="confirm-pw" type="password" autoComplete="new-password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} className="w-full" />
              </div>
              <Button type="submit" className="w-full" disabled={busy}>
                {m.resetSave}
              </Button>
              {error && (
                <p role="alert" className="text-sm text-live">
                  {error}
                </p>
              )}
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
