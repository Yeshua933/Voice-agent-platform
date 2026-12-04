// Colour helpers for business branding (P11): WCAG contrast and a dark-mode variant of an accent.
// Shared by the server (refuses unreadable colours) and the browser (applies the theme).

export const HEX = /^#[0-9a-f]{6}$/i;

function channels(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** WCAG contrast ratio between two colours (1 to 21). */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

const toHex = (rgb: number[]) => `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;

/** Mix a colour towards white (amount 0..1). */
export function lighten(hex: string, amount: number): string {
  return toHex(channels(hex).map((v) => v + (255 - v) * amount));
}

/** Mix a colour towards black (amount 0..1). */
export function darken(hex: string, amount: number): string {
  return toHex(channels(hex).map((v) => v * (1 - amount)));
}

/** The light-mode accent must read as text on white and carry white text as a button: 4.5:1. */
export const MIN_CONTRAST = 4.5;
export const LIGHT_BG = "#ffffff";
export const DARK_BG = "#0b0b0d";

export function accentProblem(hex: string): string | null {
  if (!HEX.test(hex)) return "Use a colour like #2563eb";
  const ratio = contrast(hex, LIGHT_BG);
  if (ratio < MIN_CONTRAST) return `Too light to read on white (${ratio.toFixed(1)}:1; needs ${MIN_CONTRAST}:1). Try ${suggestDarker(hex)}.`;
  return null;
}

/** The nearest darker shade that passes, as a suggestion. */
export function suggestDarker(hex: string): string {
  for (let i = 1; i <= 20; i++) {
    const d = darken(hex, i * 0.05);
    if (contrast(d, LIGHT_BG) >= MIN_CONTRAST) return d;
  }
  return "#000000";
}

/** Dark mode: lighten the accent until it reads on the dark background (4.5:1). */
export function darkVariant(hex: string): string {
  for (let i = 0; i <= 20; i++) {
    const l = lighten(hex, i * 0.05);
    if (contrast(l, DARK_BG) >= MIN_CONTRAST) return l;
  }
  return "#ffffff";
}
