/**
 * Show a cost. Money arrives as a decimal string (numeric(12,6)), so no float maths happens
 * before display. "~" marks an amount that includes an estimate (the phone line until the
 * actual Twilio charge is known).
 */
export function formatUsd(amount: string | null | undefined, estimated = false): string {
  const n = Number(amount ?? 0);
  const text = n > 0 && n < 0.0001 ? "<$0.0001" : `$${n.toFixed(4)}`;
  return estimated ? `~${text}` : text;
}

/**
 * Pesos for what businesses pay (billing): "MXN 1,499.00". The currency code is always shown, so a
 * peso amount is never mistaken for the dollar costs elsewhere in the console.
 */
export function formatMxn(amount: string | number | null | undefined): string {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", currencyDisplay: "code", minimumFractionDigits: 2 }).format(Number(amount ?? 0)).replace(/\u00a0/g, " ");
}
