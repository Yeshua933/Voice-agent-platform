/** Peso amount ("799.00") to Stripe's smallest unit (79900 centavos). */
export function toCentavos(mxn: string): number {
  return Math.round(Number(mxn) * 100);
}
