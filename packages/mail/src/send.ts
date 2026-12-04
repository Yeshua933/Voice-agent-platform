// Sending (billing plan B8). Every email is rendered in the recipient's language and written to
// email_outbox first, keyed by a dedupe key so one event never sends twice. Until gate G4 picks an
// email provider, the outbox is the only "provider": emails are kept, shown in the console, and
// not sent anywhere.

import { sql } from "drizzle-orm";
import type pg from "pg";
import { businessLocale, personLocale, schema, suggestCountry, withAdmin } from "@vap/db";
import { render, type Locale, type TemplateData } from "./templates.js";

const { emailOutbox } = schema;

/** Which provider sends email. Only the outbox exists until gate G4 is cleared. */
export function mailProvider(env: NodeJS.ProcessEnv = process.env): "outbox" {
  const p = env.MAIL_PROVIDER || "outbox";
  if (p !== "outbox") throw new Error(`MAIL_PROVIDER=${p} is not available: real email waits for gate G4`);
  return "outbox";
}

export function portalUrl(path = "/", env: NodeJS.ProcessEnv = process.env): string {
  return `${(env.PORTAL_URL || "http://127.0.0.1:3300").replace(/\/$/, "")}${path}`;
}

export interface EmailInput {
  to: string;
  template: string;
  locale: Locale;
  data: TemplateData;
  /** Same key + same recipient = the same email; it is never sent twice. */
  dedupeKey: string;
  tenantId?: string | null;
  /** The URL is a secret (a sign-in link): never kept outside development, hidden in the console. */
  secretUrl?: boolean;
}

/** Render and keep one email. Returns false when it was already sent for this key. */
export async function sendEmail(pool: pg.Pool, input: EmailInput): Promise<boolean> {
  const provider = mailProvider();
  const rendered = render(input.template, input.locale, input.data);
  const { subject } = rendered;
  // A sign-in link is a key to the account: outside development the outbox never keeps it.
  const hide = input.secretUrl && process.env.NODE_ENV === "production" && input.data.url;
  const text = hide ? rendered.text.replaceAll(input.data.url!, "[link hidden]") : rendered.text;
  const html = hide ? rendered.html.replaceAll(input.data.url!, "#") : rendered.html;
  const rows = await withAdmin(pool, (db) =>
    db
      .insert(emailOutbox)
      .values({
        subjectTenantId: input.tenantId ?? null,
        toEmail: input.to.toLowerCase(),
        locale: input.locale,
        template: input.template,
        subject,
        text,
        html,
        status: provider,
        provider,
        dedupeKey: input.dedupeKey,
      })
      .onConflictDoNothing()
      .returning({ id: emailOutbox.id }),
  );
  return rows.length > 0;
}

// ---- Who receives what

/** Kept for callers from B8: the G6 default by time zone (Mexico → es-MX, else en-US). */
export function localeForTimezone(timezone: string | null | undefined): Locale {
  return suggestCountry(null, timezone) === "MX" ? "es-MX" : "en-US";
}

/** A business's name and language (its own choice, else its country's default; B9). */
export async function businessInfo(pool: pg.Pool, tenantId: string): Promise<{ name: string; locale: Locale } | null> {
  const res = await withAdmin(pool, (db) => db.execute<{ name: string }>(sql`SELECT name FROM tenants WHERE id = ${tenantId}`));
  const t = res.rows[0];
  return t ? { name: t.name, locale: await businessLocale(pool, tenantId) } : null;
}

/** The business's owners' email addresses. */
export async function ownerEmails(pool: pg.Pool, tenantId: string): Promise<string[]> {
  const res = await withAdmin(pool, (db) =>
    db.execute<{ email: string }>(sql`SELECT u.email FROM "member" m JOIN "user" u ON u.id = m."userId" WHERE m."organizationId" = ${tenantId} AND m.role = 'owner'`),
  );
  return res.rows.map((r) => r.email);
}

/** Platform owners (platform staff with the platform_owner role). */
export async function platformOwnerEmails(pool: pg.Pool): Promise<string[]> {
  const res = await withAdmin(pool, (db) => db.execute<{ email: string }>(sql`SELECT email FROM platform_staff WHERE role = 'platform_owner'`));
  return res.rows.map((r) => r.email);
}

/** Send one template to every owner of a business, in the business's language. Returns how many were new. */
export async function emailOwners(pool: pg.Pool, tenantId: string, template: string, data: TemplateData, dedupeKey: string): Promise<number> {
  const info = await businessInfo(pool, tenantId);
  if (!info) return 0;
  let sent = 0;
  for (const to of await ownerEmails(pool, tenantId)) {
    // Each recipient in their own language when they chose one (B9), else the business's.
    const locale = (await personLocale(pool, to)) ?? info.locale;
    if (await sendEmail(pool, { to, template, locale, data: { business: info.name, ...data }, dedupeKey, tenantId })) sent++;
  }
  return sent;
}

export async function emailPlatformOwners(pool: pg.Pool, template: string, data: TemplateData, dedupeKey: string): Promise<number> {
  let sent = 0;
  for (const to of await platformOwnerEmails(pool)) if (await sendEmail(pool, { to, template, locale: "en-US", data, dedupeKey })) sent++;
  return sent;
}

/** The language for a person's own emails (sign-in links): their choice, else their first business's. */
export async function localeForEmail(pool: pg.Pool, email: string): Promise<Locale> {
  const own = await personLocale(pool, email);
  if (own) return own;
  const res = await withAdmin(pool, (db) =>
    db.execute<{ tenant: string }>(sql`
      SELECT m."organizationId" AS tenant FROM "user" u JOIN "member" m ON m."userId" = u.id
       WHERE lower(u.email) = lower(${email}) ORDER BY m."createdAt" LIMIT 1`),
  );
  return res.rows[0] ? businessLocale(pool, res.rows[0].tenant) : "en-US";
}
