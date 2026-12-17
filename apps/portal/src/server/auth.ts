// Better Auth: email magic link (gate D1 default) and organizations.
// An organization's ID is the tenant ID (tenants.id), so membership = access to that business.
// Its tables are created by packages/db migration 0005 (SQL from Better Auth's own generator).
// Better Auth connects as the runtime login switched to role vap_auth, which can only
// touch the auth tables.
import { betterAuth } from "better-auth";
import { magicLink, organization } from "better-auth/plugins";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { connectionString, loadConfig } from "@vap/db";
import { localeForEmail, sendEmail } from "@vap/mail";
import { pool } from "./db";

export const authPool = new pg.Pool({
  connectionString: connectionString(loadConfig(), "runtime"),
  options: "-c role=vap_auth",
  max: 5,
});
authPool.on("error", (error) => console.error(`Auth database connection lost: ${error.message}`));

export function isBootstrapOwner(email: string): boolean {
  const bootstrap = (process.env.PLATFORM_ADMIN_EMAILS ?? (import.meta.env.DEV ? "admin@platform.test" : ""))
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return bootstrap.includes(email.toLowerCase());
}

/** Create an unverified account only. The email link still has to prove ownership. */
export async function ensureUser(email: string) {
  await authPool.query(
    `INSERT INTO "user" ("id", "name", "email", "emailVerified")
     SELECT $1, $2, $3, false WHERE NOT EXISTS (SELECT 1 FROM "user" WHERE lower("email") = $3)
     ON CONFLICT ("email") DO NOTHING`,
    [randomUUID(), email, email.toLowerCase()],
  );
}

/** Sign-in links to hand back to a just-verified sign-up instead of emailing them (B13). */
export const signInHandOver = new Map<string, (url: string) => void>();

const baseURL = process.env.PORTAL_URL ?? "http://127.0.0.1:3300";
const secret = process.env.BETTER_AUTH_SECRET;
if (!secret && process.env.NODE_ENV === "production") {
  throw new Error("Set BETTER_AUTH_SECRET (32+ random characters) before running the portal in production");
}

export const auth = betterAuth({
  baseURL,
  // Development fallback only; production refuses to start without BETTER_AUTH_SECRET (above).
  secret: secret ?? "dev-only-secret-change-me-dev-only-secret",
  database: authPool,
  // Email + password only in development builds (import.meta.env.DEV is false in `vite build`),
  // so the owner can sign in locally without the email link. Production stays magic-link only.
  emailAndPassword: { enabled: import.meta.env.DEV, disableSignUp: true },
  plugins: [
    organization({ allowUserToCreateOrganization: false }),
    magicLink({
      // Verification requires an existing account.
      disableSignUp: true,
      expiresIn: 10 * 60,
      sendMagicLink: async ({ email, url }) => {
        // B13: right after a sign-up is verified, the link goes back to that request (the owner
        // is signed in at once) instead of a second email.
        const handOver = signInHandOver.get(email.toLowerCase());
        if (handOver) {
          signInHandOver.delete(email.toLowerCase());
          handOver(url);
          return;
        }
        // A fresh production database has no seeded owner. Grant the role only after sign-in.
        if (isBootstrapOwner(email)) await ensureUser(email);
        // B8: the sign-in email goes to the outbox (no email provider until gate G4), in the
        // language of the person's first business. Development also prints the link.
        if (import.meta.env.DEV) console.info(`\n[magic link] ${email}\n${url}\n`);
        await sendEmail(pool, { to: email, template: "sign_in_link", locale: await localeForEmail(pool, email).catch(() => "en-US" as const), data: { url }, dedupeKey: `sign_in:${randomUUID()}`, secretUrl: true });
      },
    }),
    tanstackStartCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
