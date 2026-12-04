// Translation layer (billing plan B9). Each messages file is a catalogue: the English words and a
// Spanish copy typed as the same shape, so a missing translation fails `npm run check` instead of
// showing English by accident. Code keeps reading `m.title` as before; the catalogue answers in
// the current language.
//
// The current language: on the server, the one getShell resolved for this request (kept per
// request, never in a shared variable), else the language cookie, else the browser's; in the
// browser, the page's <html lang>, which the server rendered. Changing language reloads the page.
import { createIsomorphicFn } from "@tanstack/react-start";
import { getCookie, getRequest } from "@tanstack/react-start/server";

export const LOCALES = ["es-MX", "en-US"] as const;
export type Locale = (typeof LOCALES)[number];
export const LOCALE_NAMES: Record<Locale, string> = { "es-MX": "Español (México)", "en-US": "English (US)" };
export const LOCALE_COOKIE = "vap_locale";

const isLocale = (v: unknown): v is Locale => typeof v === "string" && (LOCALES as readonly string[]).includes(v);

/** The language getShell resolved for each request being rendered (server only). */
const resolved = new WeakMap<Request, Locale>();

export function rememberLocale(request: Request, locale: Locale) {
  resolved.set(request, locale);
}

function fromAcceptLanguage(header: string | null): Locale | null {
  for (const part of (header ?? "").split(",")) {
    const tag = part.split(";")[0]!.trim().toLowerCase();
    if (tag.startsWith("es")) return "es-MX";
    if (tag.startsWith("en")) return "en-US";
  }
  return null;
}

export const currentLocale = createIsomorphicFn()
  .server((): Locale => {
    try {
      const request = getRequest();
      const known = resolved.get(request);
      if (known) return known;
      const cookie = getCookie(LOCALE_COOKIE);
      if (isLocale(cookie)) return cookie;
      return fromAcceptLanguage(request.headers.get("accept-language")) ?? "en-US";
    } catch {
      return "en-US";
    }
  })
  .client((): Locale => {
    const lang = document.documentElement.lang;
    return isLocale(lang) ? lang : lang.startsWith("es") ? "es-MX" : "en-US";
  });

type Catalogue = Record<string, unknown>;
const proxies = new WeakMap<object, unknown>();

function lookup(en: Catalogue, es: Catalogue): Catalogue {
  const cached = proxies.get(en);
  if (cached) return cached as Catalogue;
  const proxy = new Proxy(en, {
    get(_target, key) {
      const pick = currentLocale() === "es-MX" ? es : en;
      const value = pick[key as string] ?? en[key as string];
      // Nested groups (m.notices.x) are catalogues too; functions and words are returned as they are.
      if (value && typeof value === "object" && !Array.isArray(value)) {
        return lookup(en[key as string] as Catalogue, (es[key as string] ?? en[key as string]) as Catalogue);
      }
      return value;
    },
  });
  proxies.set(en, proxy);
  return proxy;
}

/** A catalogue in English and Mexican Spanish. The Spanish copy must have every key. */
export function catalogue<T extends Catalogue>(en: T, es: T): T {
  return lookup(en, es) as T;
}

// Dates and times are formatted from these tables, not from Intl: the server's Node may have
// only English locale data ("small ICU"), and a page rendered on the server must read exactly
// like the browser's, or React reports a hydration mismatch.
const MONTHS: Record<Locale, { long: string[]; short: string[] }> = {
  "es-MX": {
    long: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
    short: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"],
  },
  "en-US": {
    long: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    short: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  },
};
const pad = (n: number) => String(n).padStart(2, "0");

function formatDate(d: Date, style: "short" | "medium" | "long", l: Locale): string {
  const [day, month, year] = [d.getDate(), d.getMonth(), d.getFullYear()];
  if (l === "es-MX") {
    if (style === "long") return `${day} de ${MONTHS[l].long[month]} de ${year}`;
    if (style === "medium") return `${day} ${MONTHS[l].short[month]} ${year}`;
    return `${pad(day)}/${pad(month + 1)}/${String(year).slice(2)}`;
  }
  if (style === "long") return `${MONTHS[l].long[month]} ${day}, ${year}`;
  if (style === "medium") return `${MONTHS[l].short[month]} ${day}, ${year}`;
  return `${month + 1}/${day}/${String(year).slice(2)}`;
}

function formatTime(d: Date, seconds: boolean, l: Locale): string {
  const h = d.getHours();
  const tail = `${pad(d.getMinutes())}${seconds ? `:${pad(d.getSeconds())}` : ""}`;
  if (l === "es-MX") return `${h % 12 || 12}:${tail} ${h < 12 ? "a.m." : "p.m."}`;
  return `${h % 12 || 12}:${tail} ${h < 12 ? "AM" : "PM"}`;
}

/** Dates, times and numbers in the current language. */
export const fmt = {
  date: (iso: string | Date, style: "short" | "medium" | "long" = "medium") => formatDate(new Date(iso), style, currentLocale()),
  dateTime: (iso: string | Date, opts: { seconds?: boolean; dateStyle?: "short" | "medium" } = {}) => {
    const d = new Date(iso);
    return `${formatDate(d, opts.dateStyle ?? "medium", currentLocale())}, ${formatTime(d, opts.seconds ?? false, currentLocale())}`;
  },
  time: (iso: string | Date, seconds = false) => formatTime(new Date(iso), seconds, currentLocale()),
  /** Thousands with commas: the same in es-MX and en-US. */
  number: (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ","),
};

/** Country names for the countries the portal offers (no Intl.DisplayNames, see above). */
export const COUNTRY_NAMES: Record<Locale, Record<string, string>> = {
  "es-MX": { MX: "México", US: "Estados Unidos", CO: "Colombia", ES: "España", AR: "Argentina", CL: "Chile", PE: "Perú", CA: "Canadá", GT: "Guatemala" },
  "en-US": { MX: "Mexico", US: "United States", CO: "Colombia", ES: "Spain", AR: "Argentina", CL: "Chile", PE: "Peru", CA: "Canada", GT: "Guatemala" },
};
export const countryName = (code: string) => COUNTRY_NAMES[currentLocale()][code] ?? code;
