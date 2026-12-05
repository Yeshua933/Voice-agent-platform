// Dates and times in es-MX and en-US (billing plan B9), formatted from these tables, not from
// Intl: the server's Node may have only English locale data ("small ICU"), and a page rendered on
// the server must read exactly like the browser's, or React reports a hydration mismatch.
export type FormatLocale = "es-MX" | "en-US";

const MONTHS: Record<FormatLocale, { long: string[]; short: string[] }> = {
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

export function formatDate(d: Date, style: "short" | "medium" | "long", l: FormatLocale): string {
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

export function formatTime(d: Date, seconds: boolean, l: FormatLocale): string {
  const h = d.getHours();
  const tail = `${pad(d.getMinutes())}${seconds ? `:${pad(d.getSeconds())}` : ""}`;
  if (l === "es-MX") return `${h % 12 || 12}:${tail} ${h < 12 ? "a.m." : "p.m."}`;
  return `${h % 12 || 12}:${tail} ${h < 12 ? "AM" : "PM"}`;
}
