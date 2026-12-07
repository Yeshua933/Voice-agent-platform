// Email templates (billing plan B8), in Mexican Spanish and US English. Each email says plainly
// why it was sent. The translation layer (B9) will move these words into the shared catalogues.

export type Locale = "es-MX" | "en-US";

export interface TemplateData {
  business?: string;
  url?: string;
  /** A date already formatted for the reader, e.g. "18 dic 2026". */
  date?: string;
  days?: number;
  used?: number;
  included?: number;
  limit?: number;
  amount?: string;
  role?: string;
  plan?: string;
  oldAmount?: string;
  newAmount?: string;
  detail?: string;
  /** Short list lines, e.g. caller-question topics; "kind:price" is named in the reader's language. */
  items?: string[];
}

const KINDS: Record<Locale, Record<string, string>> = {
  "es-MX": { price: "Precios y cotizaciones", hours: "Horarios y días", location: "Ubicación", coverage: "Zona de servicio", appointment: "Citas y disponibilidad", payment: "Pagos", safety: "Seguridad (mascotas, niños, olor)" },
  "en-US": { price: "Prices and quotes", hours: "Hours and days", location: "Location", coverage: "Service area", appointment: "Appointments and availability", payment: "Payment", safety: "Safety (pets, children, smell)" },
};
const itemText = (locale: Locale, item: string) => (item.startsWith("kind:") ? (KINDS[locale][item.slice(5)] ?? item.slice(5)) : `“${item}”`);

interface Text {
  subject: string;
  /** Paragraphs of the body. */
  body: string[];
  /** Label of the main button, when there is a link. */
  action?: string;
  /** Why the reader got this email. */
  why: string;
}

type Catalog = Record<string, (d: TemplateData) => Text>;

const es: Catalog = {
  knowledge_weekly: (d) => ({
    subject: d.used === 1 ? "1 tema de preguntas de clientes espera respuesta" : `${d.used} temas de preguntas de clientes esperan respuesta`,
    body: [
      `Esta semana el agente de ${d.business} no pudo contestar algunas preguntas${d.days ? ` (${d.days} temas nuevos)` : ""}. Los más preguntados:`,
      ...(d.items ?? []).map((i) => `• ${itemText("es-MX", i)}`),
      "Contesta cada tema una vez en Conocimiento y publica: el agente lo usará desde la siguiente llamada.",
    ],
    action: "Ver preguntas",
    why: `Recibes este resumen semanal porque eres dueño de ${d.business}. Se apaga desde Conocimiento → Resumen → Aprendizaje.`,
  }),
  invite: (d) => ({
    subject: `Te invitaron a ${d.business} en el portal de tu recepcionista virtual`,
    body: [`Te agregaron al equipo de ${d.business} con el rol ${d.role}.`, "Entra con este correo; te enviaremos un enlace para iniciar sesión."],
    action: "Entrar al portal",
    why: `Recibes este correo porque alguien de ${d.business} te agregó a su equipo.`,
  }),
  sign_in_link: (d) => ({
    subject: "Tu enlace para iniciar sesión",
    body: ["Usa este enlace para entrar. Vence en 10 minutos y solo funciona una vez.", "Si no lo pediste, ignora este correo."],
    action: "Iniciar sesión",
    why: "Recibes este correo porque alguien pidió entrar con tu dirección.",
  }),
  welcome: (d) => ({
    subject: `Bienvenido: ${d.business} ya tiene su recepcionista virtual`,
    body: [`La cuenta de ${d.business} está lista.`, "En el portal puedes ver tus llamadas, darles seguimiento y ajustar lo que el asistente sabe."],
    action: "Abrir el portal",
    why: `Recibes este correo porque creaste la cuenta de ${d.business}.`,
  }),
  trial_ending: (d) => ({
    subject: `Tu prueba termina en ${d.days} ${d.days === 1 ? "día" : "días"}`,
    body: [
      `La prueba de ${d.business} termina el ${d.date}.`,
      "No se cobrará nada automáticamente. Para que tu asistente siga contestando, elige un plan antes de esa fecha; si no, las llamadas se pausan y tu historial se queda guardado.",
    ],
    action: "Elegir un plan",
    why: `Recibes este correo porque eres dueño de ${d.business}.`,
  }),
  usage_80: (d) => ({
    subject: "Llevas el 80% de tus minutos incluidos",
    body: [`${d.business} lleva ${d.used} de ${d.included} minutos incluidos este periodo.`, "Los minutos extra cuentan hacia tu límite mensual; nunca se cobra más que ese límite."],
    action: "Ver uso",
    why: `Recibes este correo porque eres dueño de ${d.business}.`,
  }),
  usage_100: (d) => ({
    subject: "Usaste todos tus minutos incluidos",
    body: [`${d.business} ya usó los ${d.included} minutos incluidos este periodo.`, `Desde ahora, los minutos extra cuentan hacia tu límite de ${d.limit} minutos extra al mes.`],
    action: "Ver facturación",
    why: `Recibes este correo porque eres dueño de ${d.business}.`,
  }),
  extra_80: (d) => ({
    subject: "Llevas el 80% de tu límite de minutos extra",
    body: [`${d.business} va cerca de su límite de ${d.limit} minutos extra este mes.`, "Al llegar al límite no se cobra nada más este mes. Puedes bajar el límite cuando quieras."],
    action: "Ver facturación",
    why: `Recibes este correo porque eres dueño de ${d.business}.`,
  }),
  extra_limit: (d) => ({
    subject: "Llegaste a tu límite de minutos extra",
    body: [`${d.business} llegó a su límite de ${d.limit} minutos extra este mes.`, "Tu asistente sigue contestando, pero no se cobra ningún minuto más este mes."],
    action: "Ver facturación",
    why: `Recibes este correo porque eres dueño de ${d.business}.`,
  }),
  usage_held: (d) => ({
    subject: "Revisaremos un día con uso fuera de lo normal",
    body: [`El ${d.date}, ${d.business} tuvo ${d.used} minutos, mucho más que un día normal.`, "Esos minutos están en espera y no se cobran hasta que los revisemos. Te avisaremos lo que decidamos."],
    action: "Ver facturación",
    why: `Recibes este correo porque eres dueño de ${d.business}.`,
  }),
  price_change: (d) => ({
    subject: `Cambio de precio de tu plan ${d.plan}`,
    body: [`A partir del ${d.date}, el plan ${d.plan} costará ${d.newAmount} al mes (antes ${d.oldAmount}).`, "Hasta esa fecha pagas el precio actual. Puedes cambiar de plan o cancelar sin costo antes."],
    action: "Ver planes",
    why: `Te avisamos con 30 días porque eres dueño de ${d.business}.`,
  }),
  payment_failed: (d) => ({
    subject: "No pudimos cobrar tu plan",
    body: [`El cobro de ${d.amount} para ${d.business} no se pudo hacer.`, "Actualiza tu método de pago para que tu asistente siga contestando. Lo intentaremos de nuevo en los próximos días."],
    action: "Actualizar método de pago",
    why: `Recibes este correo porque eres dueño de ${d.business}.`,
  }),
  suspended: (d) => ({
    subject: "Tu asistente está en pausa por un pago pendiente",
    body: [`${d.business} tiene un pago pendiente, así que tu asistente dejó de contestar llamadas.`, "Tu historial sigue disponible. Al pagar, el asistente vuelve a contestar de inmediato."],
    action: "Pagar ahora",
    why: `Recibes este correo porque eres dueño de ${d.business}.`,
  }),
  reactivated: (d) => ({
    subject: "Tu asistente vuelve a contestar",
    body: [`Recibimos tu pago. El asistente de ${d.business} vuelve a contestar llamadas.`],
    action: "Abrir el portal",
    why: `Recibes este correo porque eres dueño de ${d.business}.`,
  }),
  receipt: (d) => ({
    subject: `Recibo de pago: ${d.amount}`,
    body: [`Recibimos el pago de ${d.amount} de ${d.business}. Gracias.`, "El recibo está disponible en el enlace."],
    action: "Ver recibo",
    why: `Recibes este correo porque eres dueño de ${d.business}.`,
  }),
  signup_verify: (d) => ({
    subject: `Confirma tu correo para crear ${d.business}`,
    body: [`Recibimos una solicitud para crear la cuenta de ${d.business}.`, "Confirma que este es tu correo para crearla y empezar a configurar tu asistente. El enlace vence en 24 horas."],
    action: "Confirmar y crear mi cuenta",
    why: "Recibes este correo porque alguien se registró con tu dirección. Si no fuiste tú, ignóralo: no se creará nada.",
  }),
};

const en: Catalog = {
  knowledge_weekly: (d) => ({
    subject: d.used === 1 ? "1 caller-question topic needs an answer" : `${d.used} caller-question topics need an answer`,
    body: [
      `This week the ${d.business} agent could not answer some questions${d.days ? ` (${d.days} new topics)` : ""}. Most asked:`,
      ...(d.items ?? []).map((i) => `• ${itemText("en-US", i)}`),
      "Answer each topic once in Knowledge and publish: the agent uses it from the next call.",
    ],
    action: "See the questions",
    why: `You get this weekly summary because you own ${d.business}. Turn it off in Knowledge → Overview → Learning.`,
  }),
  invite: (d) => ({
    subject: `You were added to ${d.business} on your virtual receptionist portal`,
    body: [`You were added to the ${d.business} team as ${d.role}.`, "Sign in with this email address; we'll send you a sign-in link."],
    action: "Open the portal",
    why: `You got this email because someone at ${d.business} added you to their team.`,
  }),
  sign_in_link: () => ({
    subject: "Your sign-in link",
    body: ["Use this link to sign in. It expires in 10 minutes and works once.", "If you didn't ask for it, ignore this email."],
    action: "Sign in",
    why: "You got this email because someone asked to sign in with your address.",
  }),
  welcome: (d) => ({
    subject: `Welcome: ${d.business} has its virtual receptionist`,
    body: [`The ${d.business} account is ready.`, "In the portal you can see your calls, follow them up and adjust what the assistant knows."],
    action: "Open the portal",
    why: `You got this email because you created the ${d.business} account.`,
  }),
  trial_ending: (d) => ({
    subject: `Your trial ends in ${d.days} ${d.days === 1 ? "day" : "days"}`,
    body: [
      `The ${d.business} trial ends on ${d.date}.`,
      "Nothing is charged automatically. To keep your assistant answering, choose a plan before then; otherwise calls pause and your history is kept.",
    ],
    action: "Choose a plan",
    why: `You got this email because you own ${d.business}.`,
  }),
  usage_80: (d) => ({
    subject: "You've used 80% of your included minutes",
    body: [`${d.business} has used ${d.used} of ${d.included} included minutes this period.`, "Extra minutes count toward your monthly limit; you're never charged past it."],
    action: "See usage",
    why: `You got this email because you own ${d.business}.`,
  }),
  usage_100: (d) => ({
    subject: "You've used all your included minutes",
    body: [`${d.business} has used all ${d.included} included minutes this period.`, `From now on, extra minutes count toward your limit of ${d.limit} extra minutes a month.`],
    action: "See billing",
    why: `You got this email because you own ${d.business}.`,
  }),
  extra_80: (d) => ({
    subject: "You've used 80% of your extra-minutes limit",
    body: [`${d.business} is close to its limit of ${d.limit} extra minutes this month.`, "At the limit nothing more is charged this month. You can lower the limit at any time."],
    action: "See billing",
    why: `You got this email because you own ${d.business}.`,
  }),
  extra_limit: (d) => ({
    subject: "You've reached your extra-minutes limit",
    body: [`${d.business} reached its limit of ${d.limit} extra minutes this month.`, "Your assistant keeps answering, but no more minutes are charged this month."],
    action: "See billing",
    why: `You got this email because you own ${d.business}.`,
  }),
  usage_held: (d) => ({
    subject: "We'll review a day with unusual usage",
    body: [`On ${d.date}, ${d.business} had ${d.used} minutes, far more than a usual day.`, "Those minutes are on hold and not charged until we review them. We'll tell you what we decide."],
    action: "See billing",
    why: `You got this email because you own ${d.business}.`,
  }),
  price_change: (d) => ({
    subject: `Price change for your ${d.plan} plan`,
    body: [`From ${d.date}, the ${d.plan} plan will cost ${d.newAmount} a month (was ${d.oldAmount}).`, "Until then you pay today's price. You can change plan or cancel at no cost before."],
    action: "See plans",
    why: `We're telling you 30 days ahead because you own ${d.business}.`,
  }),
  payment_failed: (d) => ({
    subject: "We couldn't charge your plan",
    body: [`The ${d.amount} payment for ${d.business} didn't go through.`, "Update your payment method to keep your assistant answering. We'll try again over the next few days."],
    action: "Update payment method",
    why: `You got this email because you own ${d.business}.`,
  }),
  suspended: (d) => ({
    subject: "Your assistant is paused for an unpaid bill",
    body: [`${d.business} has an unpaid bill, so your assistant stopped answering calls.`, "Your history is still there. Once you pay, the assistant answers again right away."],
    action: "Pay now",
    why: `You got this email because you own ${d.business}.`,
  }),
  reactivated: (d) => ({
    subject: "Your assistant is answering again",
    body: [`We received your payment. The ${d.business} assistant is answering calls again.`],
    action: "Open the portal",
    why: `You got this email because you own ${d.business}.`,
  }),
  receipt: (d) => ({
    subject: `Payment receipt: ${d.amount}`,
    body: [`We received ${d.amount} from ${d.business}. Thank you.`, "Your receipt is at the link."],
    action: "See receipt",
    why: `You got this email because you own ${d.business}.`,
  }),
  signup_verify: (d) => ({
    subject: `Confirm your email to create ${d.business}`,
    body: [`We received a request to create the ${d.business} account.`, "Confirm this is your email to create it and start setting up your assistant. The link expires in 24 hours."],
    action: "Confirm and create my account",
    why: "You got this email because someone signed up with your address. If it wasn't you, ignore it: nothing will be created.",
  }),
  // Platform staff only (the console stays in English, gate G6).
  cost_alert: (d) => ({
    subject: `Platform alert: ${d.detail}`,
    body: [d.detail ?? "", "Open the console's Cost guard page for details."],
    action: "Open Cost guard",
    why: "You got this email because you are a platform owner.",
  }),
};

export const TEMPLATES = Object.keys(en);
export type TemplateKey = keyof typeof en;

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function render(template: string, locale: Locale, data: TemplateData): { subject: string; text: string; html: string } {
  const fn = (locale === "es-MX" ? es[template] : undefined) ?? en[template];
  if (!fn) throw new Error(`Unknown email template ${template}`);
  const t = fn(data);
  const text = [...t.body, ...(t.action && data.url ? [`${t.action}: ${data.url}`] : []), "", "—", t.why].join("\n\n");
  const html = `<!doctype html><html lang="${locale}"><meta charset="utf-8"><body style="margin:0;background:#f6f7f9;font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#1b1f24">
<div style="max-width:560px;margin:24px auto;background:#fff;border:1px solid #e4e7eb;border-radius:8px;padding:24px">
<h1 style="font-size:18px;margin:0 0 16px">${escape(t.subject)}</h1>
${t.body.map((p) => `<p style="font-size:15px;line-height:1.5;margin:0 0 12px">${escape(p)}</p>`).join("\n")}
${t.action && data.url ? `<p style="margin:20px 0"><a href="${escape(data.url)}" style="background:#2563eb;color:#fff;text-decoration:none;padding:10px 16px;border-radius:6px;display:inline-block">${escape(t.action)}</a></p>` : ""}
<p style="font-size:12px;color:#5f6b7a;border-top:1px solid #e4e7eb;padding-top:12px;margin-top:20px">${escape(t.why)}</p>
</div></body></html>`;
  return { subject: t.subject, text, html };
}
