// Applies a business's accent colour to its workspace (P11). Light mode uses the colour as
// saved (checked for 4.5:1 on white); dark mode uses a lighter shade that reads on the dark
// background. Only the accent changes; greys, status colours and layout stay the platform's.
import { DARK_BG, darken, darkVariant, lighten } from "../../lib/color";

export function BrandStyle({ accent }: { accent: string }) {
  const dark = darkVariant(accent);
  const css = `
:root{--primary:${accent};--ring:${accent};--primary-foreground:#ffffff;--primary-soft:${lighten(accent, 0.92)}}
:root[data-theme="dark"]{--primary:${dark};--ring:${dark};--primary-foreground:${DARK_BG};--primary-soft:${darken(accent, 0.75)}}
@media (prefers-color-scheme: dark){:root:not([data-theme]){--primary:${dark};--ring:${dark};--primary-foreground:${DARK_BG};--primary-soft:${darken(accent, 0.75)}}}`;
  return <style data-testid="brand-style">{css}</style>;
}
