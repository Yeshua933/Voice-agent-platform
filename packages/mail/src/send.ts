// Sending (billing plan B8). Every email is rendered in the recipient's language and written to
// email_outbox first, keyed by a dedupe key so one event never sends twice. Until gate G4 picks an
// email provider, the outbox is the only "provider": emails are kept, shown in the console, and
// not sent anywhere.

import { sql } from "drizzle-orm";
import type pg from "pg";
import { schema, withAdmin } from "@vap/db";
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

const MEXICO_ZONES = /^America\/(Mexico_City|Cancun|Merida|Monterrey|Matamoros|Chihuahua|Ciudad_Juarez|Ojinaga|Mazatlan|Bahia_Banderas|Hermosillo|Tijuana)$/;

/**
 * A business's language for email. Until the translation layer (B9) adds a setting, it follows
 * the gate G6 default: Mexico (by the business's time zone) is es-MX, everywhere else en-US.
 */
export function localeForTimezone(timezone: string | null | undefined): Locale {
  return timezone && MEXICO_ZONES.test(timezone) ? "es-MX" : "en-US";
}

export async function businessInfo(pool: pg.Pool, tenantId: string): Promise<{ name: string; locale: Locale } | null> {
  const res = await withAdmin(pool, (db) => db.execute<{ name: string; timezone: string; locale: string | null }>(sql`SELECT name, timezone, NULL::text AS locale FROM tenants WHERE id = ${tenantId}`));
  const t = res.rows[0];
  return t ? { name: t.name, locale: (t.locale as Locale | null) ?? localeForTimezone(t.timezone) } : null;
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
    if (await sendEmail(pool, { to, template, locale: info.locale, data: { business: info.name, ...data }, dedupeKey, tenantId })) sent++;
  }
  return sent;
}

export async function emailPlatformOwners(pool: pg.Pool, template: string, data: TemplateData, dedupeKey: string): Promise<number> {
  let sent = 0;
  for (const to of await platformOwnerEmails(pool)) if (await sendEmail(pool, { to, template, locale: "en-US", data, dedupeKey })) sent++;
  return sent;
}

/** The language for a person's own emails (sign-in links): that of their first business. */
export async function localeForEmail(pool: pg.Pool, email: string): Promise<Locale> {
  const res = await withAdmin(pool, (db) =>
    db.execute<{ tz: string }>(sql`
      SELECT t.timezone AS tz FROM "user" u JOIN "member" m ON m."userId" = u.id JOIN tenants t ON t.id = m."organizationId"
       WHERE lower(u.email) = lower(${email}) ORDER BY m."createdAt" LIMIT 1`),
  );
  return localeForTimezone(res.rows[0]?.tz);
}
