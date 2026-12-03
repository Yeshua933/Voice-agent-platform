// Better Auth: email magic link (gate D1 default) and organizations.
// An organization's ID is the tenant ID (tenants.id), so membership = access to that business.
// Its tables are created by packages/db migration 0005 (SQL from Better Auth's own generator).
// Better Auth connects as the runtime login switched to role vap_auth, which can only
// touch the auth tables.
import { betterAuth } from "better-auth";
import { magicLink, organization } from "better-auth/plugins";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import pg from "pg";
import { connectionString, loadConfig } from "@vap/db";

export const authPool = new pg.Pool({
  connectionString: connectionString(loadConfig(), "runtime"),
  options: "-c role=vap_auth",
  max: 5,
});
authPool.on("error", (error) => console.error(`Auth database connection lost: ${error.message}`));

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
      // Only seeded or invited users may sign in.
      disableSignUp: true,
      expiresIn: 10 * 60,
      sendMagicLink: async ({ email, url }) => {
        // Development: no email service yet (gate D1 default). The link goes to the server console.
        console.info(`\n[magic link] ${email}\n${url}\n`);
      },
    }),
    tanstackStartCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
