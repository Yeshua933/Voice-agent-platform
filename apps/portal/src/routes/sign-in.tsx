import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { signInMessages as m } from "../messages/sign-in";
import { getShell } from "../server/fns";

export const Route = createFileRoute("/sign-in")({
  beforeLoad: async () => {
    if (await getShell()) throw redirect({ to: "/calls" });
  },
  component: SignIn,
});

function SignIn() {
  return (
    <main className="mx-auto mt-16 max-w-sm space-y-8 px-4">
      <h1 className="text-2xl font-semibold">{m.title}</h1>
      {import.meta.env.DEV && <PasswordForm />}
      <MagicLinkForm />
    </main>
  );
}

/** Development only: email + password for the seeded owners (see SEED_OWNER_PASSWORD in .env.example). */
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
      <label className="block space-y-1">
        <span className="text-sm">{m.email}</span>
        <Input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full" />
      </label>
      <label className="block space-y-1">
        <span className="text-sm">{m.password}</span>
        <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full" />
      </label>
      <Button type="submit" className="w-full" disabled={busy}>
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
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/auth/sign-in/magic-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, callbackURL: "/calls" }),
    });
    if (res.ok) setSent(true);
    else setError(m.failed);
  };
  if (sent) {
    return (
      <div className="space-y-2">
        <p>{m.sent}</p>
        {import.meta.env.DEV && <p className="text-sm text-muted-foreground">{m.devHint}</p>}
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      {import.meta.env.DEV && <h2 className="text-sm font-medium text-muted-foreground">{m.orLink}</h2>}
      <label className="block space-y-1">
        <span className="text-sm">{m.email}</span>
        <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full" />
      </label>
      <Button type="submit" variant={import.meta.env.DEV ? "outline" : "default"} className="w-full">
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
