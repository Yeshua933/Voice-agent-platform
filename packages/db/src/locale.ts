// Which language a person sees (billing plan B9). In order: the person's own choice, their
// business's language, the platform default for the business's country, the browser's language
// (signed-out pages), then en-US. The admin console stays in English. Emails use the same rules
// for their recipient.
import { eq, sql } from "drizzle-orm";
import type pg from "pg";
import { withAdmin } from "./client.js";
import { platformSettings } from "./schema.js";

export const LOCALES = ["es-MX", "en-US"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en-US";
export const LOCALE_NAMES: Record<Locale, string> = { "es-MX": "Español (México)", "en-US": "English (US)" };

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}

/** Gate G6 default: Mexico → es-MX; everywhere else falls through to en-US. */
export const DEFAULT_COUNTRY_LOCALES: Record<string, Locale> = { MX: "es-MX" };
const COUNTRY_LOCALES_KEY = "country_locales";

export async function countryLocales(pool: pg.Pool): Promise<Record<string, Locale>> {
  const [row] = await withAdmin(pool, (db) => db.select().from(platformSettings).where(eq(platformSettings.key, COUNTRY_LOCALES_KEY)));
  const saved = (row?.value ?? {}) as Record<string, unknown>;
  const out: Record<string, Locale> = { ...DEFAULT_COUNTRY_LOCALES };
  for (const [country, locale] of Object.entries(saved)) if (isLocale(locale)) out[country] = locale;
  return out;
}

export async function saveCountryLocales(pool: pg.Pool, map: Record<string, Locale>, by: string): Promise<void> {
  await withAdmin(pool, (db) =>
    db
      .insert(platformSettings)
      .values({ key: COUNTRY_LOCALES_KEY, value: map, updatedBy: by })
      .onConflictDoUpdate({ target: platformSettings.key, set: { value: map, updatedBy: by, updatedAt: new Date() } }),
  );
}

const MEXICO_ZONES = /^America\/(Mexico_City|Cancun|Merida|Monterrey|Matamoros|Chihuahua|Ciudad_Juarez|Ojinaga|Mazatlan|Bahia_Banderas|Hermosillo|Tijuana)$/;

/** A country suggestion from a phone number (E.164) and time zone, e.g. +52… or America/Cancun → MX. */
export function suggestCountry(phone: string | null | undefined, timezone: string | null | undefined): string | null {
  if (phone?.startsWith("+52")) return "MX";
  if (timezone && MEXICO_ZONES.test(timezone)) return "MX";
  if (phone?.startsWith("+1")) return "US";
  return null;
}

/** The browser's Accept-Language, reduced to a supported locale (signed-out pages only). */
export function browserLocale(acceptLanguage: string | null | undefined): Locale | null {
  for (const part of (acceptLanguage ?? "").split(",")) {
    const tag = part.split(";")[0]!.trim().toLowerCase();
    if (tag.startsWith("es")) return "es-MX";
    if (tag.startsWith("en")) return "en-US";
  }
  return null;
}

export function resolveLocale(input: { person?: string | null; business?: string | null; country?: string | null; countryLocales?: Record<string, Locale>; browser?: string | null }): Locale {
  if (isLocale(input.person)) return input.person;
  if (isLocale(input.business)) return input.business;
  const byCountry = input.country ? (input.countryLocales ?? DEFAULT_COUNTRY_LOCALES)[input.country] : undefined;
  if (byCountry) return byCountry;
  const browser = browserLocale(input.browser);
  return browser ?? DEFAULT_LOCALE;
}

/** A business's language: its own choice, else its country's default, else en-US. */
export async function businessLocale(pool: pg.Pool, tenantId: string): Promise<Locale> {
  const res = await withAdmin(pool, (db) => db.execute<{ locale: string | null; country: string | null; timezone: string }>(sql`SELECT locale, country, timezone FROM tenants WHERE id = ${tenantId}`));
  const t = res.rows[0];
  if (!t) return DEFAULT_LOCALE;
  return resolveLocale({ business: t.locale, country: t.country ?? suggestCountry(null, t.timezone), countryLocales: await countryLocales(pool) });
}

/** A person's own choice, by their sign-in email, if they made one. */
export async function personLocale(pool: pg.Pool, email: string): Promise<Locale | null> {
  const res = await withAdmin(pool, (db) =>
    db.execute<{ locale: string | null }>(sql`SELECT s.locale FROM "user" u JOIN user_settings s ON s.user_id = u.id WHERE lower(u.email) = lower(${email})`),
  );
  const l = res.rows[0]?.locale;
  return isLocale(l) ? l : null;
}
