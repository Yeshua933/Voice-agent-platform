import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { SettingsSection } from "../../components/patterns/settings";
import { Button } from "../../components/ui/button";
import { Input, Select } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { toast } from "../../components/ui/toaster";
import { LOCALES, LOCALE_NAMES, currentLocale, type Locale } from "../../lib/i18n";
import { setupMessages as m } from "../../messages/setup";

/** Countries a business can pick (B9). Mexico first; more are added with their languages. */
const COUNTRIES = ["MX", "US", "CO", "ES", "AR", "CL", "PE", "CA", "GT"];
const countryName = (code: string) => new Intl.DisplayNames([currentLocale()], { type: "region" }).of(code) ?? code;
import { getBusinessSettings, saveBusinessSettings } from "../../server/fns";

export const Route = createFileRoute("/_app/settings/business")({
  component: Business,
});

function Business() {
  const b = m.business;
  const { shell } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["business", shell.active?.tenantId], queryFn: () => getBusinessSettings() });
  const zones = useMemo(() => Intl.supportedValuesOf("timeZone"), []);
  const [name, setName] = useState("");
  const [timezone, setTimezone] = useState("");
  const [country, setCountry] = useState("");
  const [locale, setLocale] = useState("");
  const [busy, setBusy] = useState(false);
  const data = query.data;
  useEffect(() => {
    if (data) {
      setName(data.name);
      setTimezone(data.timezone);
      setCountry(data.country ?? "");
      setLocale(data.locale ?? "");
    }
  }, [data]);
  if (!data) return <p className="text-muted-foreground">…</p>;
  const dirty = name !== data.name || timezone !== data.timezone || country !== (data.country ?? "") || locale !== (data.locale ?? "");
  // With no country saved, the suggested one decides the default (as on the server).
  const countryDefault = data.countryDefaults[country || (data.countrySuggestion ?? "")] ?? "en-US";

  return (
    <>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await saveBusinessSettings({ data: { name: name.trim(), timezone, country: country || null, locale: (locale || null) as "es-MX" | "en-US" | null } });
            toast.success(b.saved);
            // A new language shows after a reload (B9): the page is rendered in it from the server.
            if (locale !== (data.locale ?? "") || country !== (data.country ?? "")) window.location.reload();
            await queryClient.invalidateQueries({ queryKey: ["business"] });
            await queryClient.invalidateQueries();
          } catch (err) {
            toast.error((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <SettingsSection
          title={b.title}
          description={data.canEdit ? b.description : `${b.description} ${b.readOnly}`}
          testId="business"
          footer={
            data.canEdit && (
              <Button type="submit" disabled={!dirty || busy || name.trim().length < 2}>
                {b.save}
              </Button>
            )
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="business-name">{b.name}</Label>
              <Input id="business-name" className="w-full" value={name} disabled={!data.canEdit} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="business-tz">{b.timezone}</Label>
              <Select id="business-tz" className="w-full" value={timezone} disabled={!data.canEdit} onChange={(e) => setTimezone(e.target.value)}>
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z.replace(/_/g, " ")}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="business-country">{b.country}</Label>
              <Select id="business-country" className="w-full" value={country} disabled={!data.canEdit} onChange={(e) => setCountry(e.target.value)}>
                <option value="">{b.countryNone}</option>
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {countryName(c)}
                  </option>
                ))}
              </Select>
              <p className="text-xs text-muted-foreground">{b.countryHelp(data.countrySuggestion ? countryName(data.countrySuggestion) : null)}</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="business-locale">{b.language}</Label>
              <Select id="business-locale" className="w-full" value={locale} disabled={!data.canEdit} onChange={(e) => setLocale(e.target.value)}>
                <option value="">{b.languageDefault(LOCALE_NAMES[countryDefault as Locale] ?? countryDefault)}</option>
                {LOCALES.map((l) => (
                  <option key={l} value={l}>
                    {LOCALE_NAMES[l]}
                  </option>
                ))}
              </Select>
              <p className="text-xs text-muted-foreground">{b.languageHelp}</p>
            </div>
          </div>
        </SettingsSection>
      </form>
      <SettingsSection title={b.retentionTitle} description={b.retentionDescription}>
        <p className="text-sm">
          <span className="text-lg font-semibold tabular-nums">{b.retention(data.retentionDays)}</span>
          <span className="ml-2 text-muted-foreground">{b.retentionNote}</span>
        </p>
      </SettingsSection>
    </>
  );
}
