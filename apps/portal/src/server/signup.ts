// Self-serve sign-up (billing plan B13). Off unless the platform opens it, or the person has an
// invite code from a partner. The owner proves the email with a link; only then is anything
// created. Limits against abuse: requests per IP address per hour and per email per day, one
// account per email, and one trial per email domain (per address for webmail) and per phone.
import { createHash, createHmac, randomBytes } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { isLocale, schema, withAdmin } from "@vap/db";
import { portalUrl, sendEmail } from "@vap/mail";
import { createBusiness } from "./admin";
import { authPool } from "./auth";
import { pool } from "./db";

const { platformSettings, plans, signupRequests } = schema;

export const SIGNUP_LIMITS = { perIpPerHour: 5, perEmailPerDay: 3, tokenHours: 24 };
const FREE_EMAIL = new Set(["gmail.com", "hotmail.com", "outlook.com", "live.com", "yahoo.com", "yahoo.com.mx", "icloud.com", "prodigy.net.mx", "protonmail.com", "proton.me", "aol.com"]);
const TIMEZONES: Record<string, string> = { MX: "America/Mexico_City", US: "America/New_York", CO: "America/Bogota", ES: "Europe/Madrid", AR: "America/Argentina/Buenos_Aires", CL: "America/Santiago", PE: "America/Lima" };

export interface SignupSettings {
  /** Anyone may sign up. Off by default: then only invite codes work. */
  enabled: boolean;
  inviteCodes: string[];
}

export async function signupSettings(): Promise<SignupSettings> {
  const [row] = await withAdmin(pool, (db) => db.select().from(platformSettings).where(eq(platformSettings.key, "signup")));
  const v = (row?.value ?? {}) as Partial<SignupSettings>;
  return { enabled: v.enabled === true, inviteCodes: Array.isArray(v.inviteCodes) ? v.inviteCodes.filter((c): c is string => typeof c === "string") : [] };
}

export async function saveSignupSettings(settings: SignupSettings, by: string) {
  await withAdmin(pool, (db) =>
    db
      .insert(platformSettings)
      .values({ key: "signup", value: settings, updatedBy: by })
      .onConflictDoUpdate({ target: platformSettings.key, set: { value: settings, updatedBy: by, updatedAt: new Date() } }),
  );
}

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
export const hashIp = (ip: string) => createHmac("sha256", process.env.BETTER_AUTH_SECRET || "vap-dev").update(ip).digest("hex");
const domainOf = (email: string) => email.split("@")[1] ?? "";

export class SignupRefused extends Error {}

/** Is a trial for this email (its domain, for company domains) or phone already taken? */
async function trialTaken(email: string, phone: string): Promise<boolean> {
  const domain = domainOf(email);
  const sameDomain = FREE_EMAIL.has(domain) ? sql`lower(email) = ${email}` : sql`email_domain = ${domain}`;
  const res = await withAdmin(pool, (db) =>
    db.execute<{ n: number }>(sql`
      SELECT count(*)::int AS n FROM signup_requests
       WHERE verified_at IS NOT NULL AND (${sameDomain} OR phone = ${phone})`),
  );
  return (res.rows[0]?.n ?? 0) > 0;
}

async function hasAccount(email: string): Promise<boolean> {
  const res = await withAdmin(pool, (db) => db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM "user" WHERE lower(email) = ${email}`));
  return (res.rows[0]?.n ?? 0) > 0;
}

export interface SignupInput {
  businessName: string;
  email: string;
  phone: string;
  country: string;
  inviteCode?: string;
}

/** Check the limits, keep the request and email a verification link. Nothing else is created. */
export async function requestSignup(input: SignupInput, ip: string, locale: string): Promise<void> {
  const settings = await signupSettings();
  const code = input.inviteCode?.trim();
  if (!settings.enabled && !(code && settings.inviteCodes.includes(code))) throw new SignupRefused("closed");
  const email = input.email.trim().toLowerCase();
  const ipHash = hashIp(ip);
  const counts = await withAdmin(pool, (db) =>
    db.execute<{ ip: number; email: number }>(sql`
      SELECT count(*) FILTER (WHERE ip_hash = ${ipHash} AND created_at > now() - interval '1 hour')::int AS ip,
             count(*) FILTER (WHERE lower(email) = ${email} AND created_at > now() - interval '1 day')::int AS email
        FROM signup_requests`),
  );
  const c = counts.rows[0]!;
  if (c.ip >= SIGNUP_LIMITS.perIpPerHour || c.email >= SIGNUP_LIMITS.perEmailPerDay) throw new SignupRefused("too_many");
  if (await hasAccount(email)) throw new SignupRefused("has_account");
  if (await trialTaken(email, input.phone)) throw new SignupRefused("trial_taken");

  const token = randomBytes(32).toString("base64url");
  const lang = isLocale(locale) ? locale : "en-US";
  await withAdmin(pool, (db) =>
    db.insert(signupRequests).values({
      email,
      emailDomain: domainOf(email),
      phone: input.phone,
      businessName: input.businessName.trim(),
      country: input.country,
      locale: lang,
      ipHash,
      tokenHash: sha256(token),
    }),
  );
  await sendEmail(pool, {
    to: email,
    template: "signup_verify",
    locale: lang,
    data: { business: input.businessName.trim(), url: portalUrl(`/sign-up/verify?token=${token}`) },
    dedupeKey: `signup:${sha256(token)}`,
    secretUrl: true,
  });
}

function slug(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30);
  return `${base || "negocio"}-${randomBytes(2).toString("hex")}`;
}

/** The email is proven: create the business and its owner. Returns the owner's email. */
export async function completeSignup(token: string): Promise<{ email: string; tenantId: string }> {
  const [req] = await withAdmin(pool, (db) =>
    db
      .select()
      .from(signupRequests)
      .where(and(eq(signupRequests.tokenHash, sha256(token)), gt(signupRequests.createdAt, new Date(Date.now() - SIGNUP_LIMITS.tokenHours * 3_600_000)))),
  );
  if (!req) throw new SignupRefused("link_invalid");
  // One use only: the link signs the owner in, so it must not keep working after that.
  if (req.verifiedAt) throw new SignupRefused("link_invalid");
  // Checked again: two links could have been requested before either was used.
  if ((await hasAccount(req.email)) || (await trialTaken(req.email, req.phone))) throw new SignupRefused("trial_taken");

  // Self-serve businesses start on the first public plan, as a free trial they start themselves
  // on the Billing page (no card, nothing charged on its own).
  const [plan] = await withAdmin(pool, (db) =>
    db.select({ key: plans.key }).from(plans).where(and(eq(plans.public, true), eq(plans.active, true), sql`${plans.trialDays} > 0`)).orderBy(plans.placeholder, plans.sort).limit(1),
  );
  // Self-serve never gets the free pilot plan; without a plan that has a trial, sign-up is closed.
  if (!plan) throw new SignupRefused("closed");
  const claimed = await withAdmin(pool, (db) =>
    db.update(signupRequests).set({ verifiedAt: new Date() }).where(and(eq(signupRequests.id, req.id), sql`${signupRequests.verifiedAt} IS NULL`)).returning({ id: signupRequests.id }),
  );
  if (!claimed[0]) throw new SignupRefused("link_invalid");
  const tenantId = slug(req.businessName);
  try {
    await createBusiness(
      {
        id: tenantId,
        name: req.businessName,
        timezone: TIMEZONES[req.country] ?? "America/Mexico_City",
        publicPhone: req.phone,
        ownerEmail: req.email,
        planKey: plan.key,
        country: req.country,
        locale: req.locale,
      },
      `self-serve:${req.email}`,
    );
  } catch (error) {
    // Nothing was created: release the request so the person can try again.
    await withAdmin(pool, (db) => db.update(signupRequests).set({ verifiedAt: null }).where(eq(signupRequests.id, req.id)));
    throw error;
  }
  await authPool.query(`UPDATE "user" SET "emailVerified" = true WHERE lower("email") = lower($1)`, [req.email]);
  await withAdmin(pool, (db) => db.update(signupRequests).set({ subjectTenantId: tenantId }).where(eq(signupRequests.id, req.id)));
  return { email: req.email, tenantId };
}

/** Requests for the console: the latest, with their outcome. */
export async function recentSignups() {
  return withAdmin(pool, (db) =>
    db
      .select({ id: signupRequests.id, email: signupRequests.email, businessName: signupRequests.businessName, createdAt: signupRequests.createdAt, verifiedAt: signupRequests.verifiedAt, tenantId: signupRequests.subjectTenantId })
      .from(signupRequests)
      .orderBy(sql`${signupRequests.id} DESC`)
      .limit(30),
  );
}

