// Visible text for a business's Usage page (billing plan B2). Minutes only, never money.
import { catalogue } from "../lib/i18n";
const en = {
  title: "Usage",
  intro: "Minutes your agent spent on calls this billing period. Only calls that ended normally count, each rounded up to the started minute.",
  period: (from: string, to: string) => `Billing period: ${from} – ${to}`,
  used: "Minutes used",
  of: (n: number) => `of ${n.toLocaleString("en-US")} included`,
  calls: (n: number) => (n === 1 ? "1 call" : `${n.toLocaleString("en-US")} calls`),
  extra: "Extra minutes",
  extraOf: (n: number) => (n === 0 ? "Extra minutes are off: none will be charged" : `of your limit of ${n.toLocaleString("en-US")} a month`),
  extraNone: "None so far",
  byDay: "Minutes by day",
  noCalls: "No calls yet this period.",
  notices: {
    included_80: "You have used 80% of the minutes included in your plan this period.",
    included_100: "You have used all the minutes included in your plan. Extra minutes now count toward your monthly limit.",
    extra_80: "You have used 80% of your limit on extra minutes. When it is reached, no more minutes are charged this month.",
  } as Record<string, string>,
  bell: {
    included_80: "80% of your included minutes used",
    included_100: "All included minutes used",
    extra_80: "80% of your extra-minutes limit used",
  } as Record<string, string>,
  /** A notice's text, including a held day ("usage_held:2026-12-04", billing plan B6). */
  notice(kind: string): string {
    const held = kind.match(/^usage_held:(.+)$/);
    if (held) return `Usage on ${held[1]} was much higher than usual, so it is on hold for review and not charged. We'll let you know what we decide.`;
    return usageMessages.notices[kind] ?? kind;
  },
  bellText(kind: string): string {
    const held = kind.match(/^usage_held:(.+)$/);
    if (held) return `Unusual usage on ${held[1]} held for review (not charged)`;
    return usageMessages.bell[kind] ?? kind;
  },
};

const es: typeof en = {
  title: "Uso",
  intro: "Minutos que tu agente pasó en llamadas este periodo de facturación. Solo cuentan las llamadas que terminaron normalmente, cada una redondeada al minuto iniciado.",
  period: (from: string, to: string) => `Periodo de facturación: ${from} – ${to}`,
  used: "Minutos usados",
  of: (n: number) => `de ${n.toLocaleString("es-MX")} incluidos`,
  calls: (n: number) => (n === 1 ? "1 llamada" : `${n.toLocaleString("es-MX")} llamadas`),
  extra: "Minutos extra",
  extraOf: (n: number) => (n === 0 ? "Los minutos extra están apagados: no se cobrará ninguno" : `de tu límite de ${n.toLocaleString("es-MX")} al mes`),
  extraNone: "Ninguno por ahora",
  byDay: "Minutos por día",
  noCalls: "Todavía no hay llamadas en este periodo.",
  notices: {
    included_80: "Llevas el 80% de los minutos incluidos en tu plan este periodo.",
    included_100: "Usaste todos los minutos incluidos en tu plan. Los minutos extra cuentan ahora hacia tu límite mensual.",
    extra_80: "Llevas el 80% de tu límite de minutos extra. Al llegar al límite, no se cobran más minutos este mes.",
  } as Record<string, string>,
  bell: {
    included_80: "80% de tus minutos incluidos usados",
    included_100: "Todos los minutos incluidos usados",
    extra_80: "80% de tu límite de minutos extra usado",
  } as Record<string, string>,
  notice(kind: string): string {
    const held = kind.match(/^usage_held:(.+)$/);
    if (held) return `El uso del ${held[1]} fue mucho mayor de lo normal, así que está en revisión y no se cobra. Te avisaremos lo que decidamos.`;
    return usageMessages.notices[kind] ?? kind;
  },
  bellText(kind: string): string {
    const held = kind.match(/^usage_held:(.+)$/);
    if (held) return `Uso fuera de lo normal el ${held[1]} en revisión (no se cobra)`;
    return usageMessages.bell[kind] ?? kind;
  },
};

export const usageMessages = catalogue(en, es);
