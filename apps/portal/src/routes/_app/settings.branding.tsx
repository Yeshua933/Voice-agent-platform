import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Phone, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { SettingsSection } from "../../components/patterns/settings";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { toast } from "../../components/ui/toaster";
import { HEX, LIGHT_BG, MIN_CONTRAST, accentProblem, contrast, lighten } from "../../lib/color";
import { setupMessages as m } from "../../messages/setup";
import { getBranding, saveBranding } from "../../server/fns";

/** Business branding (P11): accent colour with a live contrast check, and a small logo. */
export const Route = createFileRoute("/_app/settings/branding")({
  component: Branding,
});

const PLATFORM_BLUE = "#2563eb";
const TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];

function Branding() {
  const b = m.branding;
  const { shell } = Route.useRouteContext();
  const query = useQuery({ queryKey: ["branding", shell.active?.tenantId], queryFn: () => getBranding() });
  const [accent, setAccent] = useState<string | null>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (query.data) {
      setAccent(query.data.accent);
      setLogo(query.data.logo);
    }
  }, [query.data]);
  if (!query.data) return <p className="text-muted-foreground">…</p>;

  const shown = accent && HEX.test(accent) ? accent : PLATFORM_BLUE;
  const problem = accent ? accentProblem(accent) : null;
  const ratio = HEX.test(shown) ? contrast(shown, LIGHT_BG) : 0;
  const dirty = accent !== query.data.accent || logo !== query.data.logo;

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!TYPES.includes(f.type)) return toast.error(b.wrongType);
    if (f.size > 100 * 1024) return toast.error(b.tooBig);
    const reader = new FileReader();
    reader.onload = () => setLogo(String(reader.result));
    reader.readAsDataURL(f);
  };

  return (
    <SettingsSection
      title={b.title}
      description={b.description}
      testId="branding"
      footer={
        <Button
          disabled={!dirty || busy || Boolean(problem)}
          onClick={async () => {
            setBusy(true);
            try {
              await saveBranding({ data: { accent: accent || null, logo } });
              toast.success(b.saved);
              // The accent and logo are part of the page shell: reload to apply them everywhere.
              setTimeout(() => window.location.reload(), 600);
            } catch (e) {
              toast.error((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
          data-testid="save-branding"
        >
          {b.save}
        </Button>
      }
    >
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="accent-hex">{b.accent}</Label>
            <div className="flex items-center gap-2">
              <input type="color" aria-label={b.accent} value={shown} onChange={(e) => setAccent(e.target.value)} className="h-9 w-12 cursor-pointer rounded-md border border-input bg-surface p-1" />
              <Input id="accent-hex" className="w-32 font-mono" value={accent ?? ""} placeholder={PLATFORM_BLUE} onChange={(e) => setAccent(e.target.value || null)} aria-invalid={Boolean(problem)} data-testid="accent-input" />
              {accent && (
                <Button variant="ghost" size="sm" onClick={() => setAccent(null)}>
                  {b.reset}
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">{b.accentHelp}</p>
            <p className={problem ? "text-xs text-live" : "text-xs text-ok"} data-testid="contrast">
              {problem ?? b.contrast(ratio.toFixed(1), ratio >= MIN_CONTRAST)}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label>{b.logo}</Label>
            <div className="flex items-center gap-3">
              <span className="flex size-14 items-center justify-center overflow-hidden rounded-md border border-border bg-canvas">
                {logo ? <img src={logo} alt={b.logo} className="size-full object-contain" /> : <span className="text-xs text-muted-foreground">—</span>}
              </span>
              <input ref={file} type="file" accept={TYPES.join(",")} className="sr-only" onChange={(e) => pick(e.target.files?.[0])} data-testid="logo-file" />
              <Button variant="secondary" size="sm" onClick={() => file.current?.click()}>
                <Upload />
                {b.upload}
              </Button>
              {logo && (
                <Button variant="ghost" size="sm" onClick={() => setLogo(null)}>
                  {b.removeLogo}
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">{b.logoHelp}</p>
          </div>
        </div>
        <div className="space-y-2">
          <Label>{b.preview}</Label>
          <div className="space-y-3 rounded-lg border border-border bg-canvas p-4" data-testid="brand-preview">
            <div className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium" style={{ background: lighten(shown, 0.92), color: shown }}>
              <Phone className="size-4" aria-hidden />
              {b.sampleNav}
            </div>
            <button type="button" className="h-9 rounded-md px-3 text-sm font-medium text-white" style={{ background: shown }} tabIndex={-1}>
              {b.sampleButton}
            </button>
            <p className="text-sm">
              <span style={{ color: shown }} className="font-medium underline">
                {b.sampleLink}
              </span>
            </p>
            <Badge tone="outline">{shown}</Badge>
          </div>
        </div>
      </div>
    </SettingsSection>
  );
}
