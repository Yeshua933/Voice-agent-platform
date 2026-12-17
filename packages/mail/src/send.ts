// Sending (billing plan B8). Every email is rendered in the recipient's language and written to
// email_outbox first, keyed by a dedupe key so one event never sends twice. MAIL_PROVIDER picks
// what happens next: "outbox" (the default) only keeps the email and shows it in the console;
// "resend" (gate G4) also sends it through Resend's HTTP API and records "sent" or "failed".

import { sql } from "drizzle-orm";
import type pg from "pg";
import { businessLocale, personLocale, schema, suggestCountry, withAdmin } from "@vap/db";
import { render, type Locale, type TemplateData } from "./templates.js";

const { emailOutbox } = schema;

export type MailProvider = "outbox" | "resend";

/** Which provider sends email: the outbox (kept, not sent) or Resend. */
export function mailProvider(env: NodeJS.ProcessEnv = process.env): MailProvider {
  const p = env.MAIL_PROVIDER || "outbox";
  if (p === "outbox") return p;
  if (p === "resend") {
    if (!env.RESEND_API_KEY || !env.MAIL_FROM) throw new Error("MAIL_PROVIDER=resend needs RESEND_API_KEY and MAIL_FROM");
    return p;
  }
  throw new Error(`MAIL_PROVIDER=${p} is not supported (use outbox or resend)`);
}

/** Send one rendered email through Resend. Returns Resend's email id. */
export async function sendViaResend(
  msg: { to: string; subject: string; text: string; html: string },
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const res = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [msg.to], subject: msg.subject, text: msg.text, html: msg.html }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!res.ok || !body.id) throw new Error(`Resend ${res.status}: ${body.message ?? "no id returned"}`);
  return body.id;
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

/** Render the stored copy separately so HTML escaping cannot preserve a secret URL. */
export function outboxCopy(input: EmailInput, production: boolean) {
  const secret = input.secretUrl || input.template === "sign_in_link" || input.template === "signup_verify";
  return render(input.template, input.locale, production && secret ? { ...input.data, url: "#" } : input.data);
}

/** Returns false on duplicate or failed delivery. */
export async function sendEmail(pool: pg.Pool, input: EmailInput): Promise<boolean> {
  const provider = mailProvider();
  const rendered = render(input.template, input.locale, input.data);
  const { subject } = rendered;
  const { text, html } = outboxCopy(input, process.env.NODE_ENV === "production");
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
        status: provider === "outbox" ? "outbox" : "pending",
        provider,
        dedupeKey: input.dedupeKey,
      })
      .onConflictDoNothing()
      .returning({ id: emailOutbox.id }),
  );
  if (rows.length === 0) return false;
  if (provider === "resend") {
    // The real email carries the real link; only the kept copy hides it.
    let update: Partial<typeof emailOutbox.$inferInsert>;
    try {
      const providerId = await sendViaResend({ to: input.to, subject, text: rendered.text, html: rendered.html });
      update = { status: "sent", providerId, sentAt: new Date() };
    } catch (err) {
      update = { status: "failed", error: String((err as Error).message ?? err).slice(0, 500) };
      console.error(`email ${input.template} to recipient failed: ${update.error}`);
    }
    await withAdmin(pool, (db) => db.update(emailOutbox).set(update).where(sql`${emailOutbox.id} = ${rows[0]!.id}`));
    return update.status === "sent";
  }
  return true;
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
