import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { signUpMessages as m } from "../messages/sign-up";
import { completeSignupFn } from "../server/fns";

/** The link from the sign-up email (B13): creates the business, signs the owner in, opens the wizard. */
export const Route = createFileRoute("/sign-up_/verify")({
  validateSearch: (s: Record<string, unknown>) => ({ token: typeof s.token === "string" ? s.token : "" }),
  component: Verify,
});

function Verify() {
  const { token } = Route.useSearch();
  const [error, setError] = useState("");
  useEffect(() => {
    // A POST from the page, so a link preview or prefetch cannot create the account.
    completeSignupFn({ data: { token } })
      .then((res) => (res.ok ? window.location.assign(res.url) : setError(m.reasons[res.reason] ?? m.failed)))
      .catch(() => setError(m.failed));
  }, [token]);
  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas px-4">
      <div className="max-w-sm space-y-3 text-center" data-testid="signup-verify">
        {error ? (
          <>
            <p className="text-sm text-live" role="alert">
              {error}
            </p>
            <Link to="/sign-up" search={{ code: undefined }} className="text-sm font-medium text-primary hover:underline">
              {m.title}
            </Link>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{m.verifying}</p>
        )}
      </div>
    </main>
  );
}
