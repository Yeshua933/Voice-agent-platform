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
  return (
    <main className="mx-auto mt-16 max-w-sm px-4">
      <h1 className="mb-4 text-2xl font-semibold">{m.title}</h1>
      {sent ? (
        <div className="space-y-2">
          <p>{m.sent}</p>
          {import.meta.env.DEV && <p className="text-sm text-muted-foreground">{m.devHint}</p>}
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <label className="block space-y-1">
            <span className="text-sm">{m.email}</span>
            <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full" />
          </label>
          <Button type="submit" className="w-full">
            {m.send}
          </Button>
          {error && (
            <p role="alert" className="text-sm text-live">
              {error}
            </p>
          )}
        </form>
      )}
    </main>
  );
}
