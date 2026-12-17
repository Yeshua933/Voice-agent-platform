import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { MailCheck, PhoneCall } from "lucide-react";
import { useState } from "react";
import { Button } from "../components/ui/button";
import { Input, Select } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { currentLocale } from "../lib/i18n";
import { signUpMessages as m } from "../messages/sign-up";
import { getShell, getSignupOptions, requestSignupFn } from "../server/fns";

/**
 * Self-serve sign-up (billing plan B13): open when the platform allows it, otherwise with an
 * invite code. Only a request is kept until the owner opens the link in their email.
 */
export const Route = createFileRoute("/sign-up")({
  validateSearch: (s: Record<string, unknown>) => ({ code: typeof s.code === "string" ? s.code : undefined }),
  beforeLoad: async () => {
    if (await getShell()) throw redirect({ to: "/calls" });
  },
  loader: () => getSignupOptions(),
  component: SignUp,
});

function SignUp() {
  const options = Route.useLoaderData();
  const search = Route.useSearch();
  const [form, setForm] = useState({ businessName: "", email: "", phone: "", country: currentLocale() === "es-MX" ? "MX" : "US", inviteCode: search.code ?? "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  const field = (key: keyof typeof form, label: string, props: Record<string, unknown> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`su-${key}`} className="block">
        {label}
      </Label>
      <Input id={`su-${key}`} className="w-full" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...props} />
    </div>
  );
  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="space-y-1.5">
          <div className="mb-6 flex items-center gap-2 text-base font-semibold">
            <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <PhoneCall className="size-4" aria-hidden />
            </span>
          </div>
          <h1 className="text-2xl font-semibold">{m.title}</h1>
          <p className="text-sm text-muted-foreground">{options.available ? m.subtitle : m.reasons.unavailable}</p>
        </div>
        {!options.available ? (
          <Link to="/sign-in" className="block text-center font-medium text-primary hover:underline">{m.signIn}</Link>
        ) : sent ? (
          <div className="flex gap-3 rounded-md bg-primary-soft p-4 text-sm" role="status" data-testid="signup-sent">
            <MailCheck className="size-5 shrink-0 text-primary" aria-hidden />
            {m.sent(sent)}
          </div>
        ) : (
          <form
            className="space-y-4 rounded-xl border border-border bg-surface p-6 shadow-sm"
            data-testid="signup-form"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                const res = await requestSignupFn({ data: { ...form, phone: form.phone.replace(/[\s-]/g, ""), inviteCode: form.inviteCode || undefined } });
                if (res.ok) setSent(form.email.trim());
                else setError(m.reasons[res.reason] ?? m.failed);
              } catch {
                setError(m.failed);
              } finally {
                setBusy(false);
              }
            }}
          >
            {!options.open && <p className="text-sm text-muted-foreground">{m.closed}</p>}
            {field("businessName", m.businessName, { required: true, minLength: 2 })}
            {field("email", m.email, { type: "email", required: true, autoComplete: "email" })}
            <div className="space-y-1.5">
              {field("phone", m.phone, { type: "tel", required: true, placeholder: "+529981234567" })}
              <p className="text-xs text-muted-foreground">{m.phoneHelp}</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="su-country" className="block">
                {m.country}
              </Label>
              <Select id="su-country" className="w-full" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })}>
                {Object.entries(m.countries).map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </Select>
            </div>
            {!options.open && field("inviteCode", m.inviteCode, { required: true })}
            {error && (
              <p className="text-sm text-live" role="alert" data-testid="signup-error">
                {error}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={busy}>
              {m.submit}
            </Button>
            <p className="text-center text-sm text-muted-foreground">
              {m.haveAccount}{" "}
              <Link to="/sign-in" className="font-medium text-primary hover:underline">
                {m.signIn}
              </Link>
            </p>
          </form>
        )}
      </div>
    </main>
  );
}
