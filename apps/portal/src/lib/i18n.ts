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

/** Dates, times and numbers in the current language. */
export const fmt = {
  date: (iso: string | Date, style: "short" | "medium" | "long" = "medium") => new Date(iso).toLocaleDateString(currentLocale(), { dateStyle: style }),
  dateTime: (iso: string | Date) => new Date(iso).toLocaleString(currentLocale(), { dateStyle: "medium", timeStyle: "short" }),
  time: (iso: string | Date) => new Date(iso).toLocaleTimeString(currentLocale(), { timeStyle: "short" }),
  number: (n: number) => n.toLocaleString(currentLocale()),
};
