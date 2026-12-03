import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { useState } from "react";
import { recentCalls } from "../server/calls";
import { currentUser } from "../server/session";

const loadHome = createServerFn({ method: "GET" }).handler(async () => {
  const me = await currentUser(getRequest());
  if (!me) return { signedIn: false as const };
  const calls = await recentCalls(me.tenantIds);
  return {
    signedIn: true as const,
    email: me.user.email,
    tenantIds: me.tenantIds,
    calls: calls.map((c) => ({ ...c, startedAt: c.startedAt.toISOString() })),
  };
});

export const Route = createFileRoute("/")({
  loader: () => loadHome(),
  component: Home,
});

function Home() {
  const data = Route.useLoaderData();
  return data.signedIn ? <CallList {...data} /> : <SignIn />;
}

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
      body: JSON.stringify({ email, callbackURL: "/" }),
    });
    if (res.ok) setSent(true);
    else setError("Could not send the link.");
  };
  return (
    <main>
      <h1>Call portal</h1>
      {sent ? (
        <p>Check your email for a sign-in link. (In development the link is printed in the portal's server console.)</p>
      ) : (
        <form onSubmit={submit}>
          <label>
            Email <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>{" "}
          <button type="submit">Send sign-in link</button>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
    </main>
  );
}

function CallList(props: {
  email: string;
  tenantIds: string[];
  calls: Array<{ id: string; tenantId: string; status: string; startedAt: string; callerMasked: string | null }>;
}) {
  const router = useRouter();
  const signOut = async () => {
    await fetch("/api/auth/sign-out", { method: "POST" });
    await router.invalidate();
  };
  return (
    <main>
      <h1>Call portal</h1>
      <p>
        Signed in as {props.email} · businesses: {props.tenantIds.join(", ") || "none"} ·{" "}
        <button onClick={signOut}>Sign out</button>
      </p>
      <h2>Recent calls</h2>
      {props.calls.length === 0 ? (
        <p>No calls yet.</p>
      ) : (
        <ul>
          {props.calls.map((c) => (
            <li key={c.id}>
              <Link to="/calls/$callId" params={{ callId: c.id }}>
                {new Date(c.startedAt).toLocaleString()} · {c.tenantId} · {c.callerMasked ?? "unknown caller"} · {c.status}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
