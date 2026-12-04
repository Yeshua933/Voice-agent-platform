import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { SettingsSection } from "../../components/patterns/settings";
import { Button } from "../../components/ui/button";
import { Input, Select } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { toast } from "../../components/ui/toaster";
import { setupMessages as m } from "../../messages/setup";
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
  const [busy, setBusy] = useState(false);
  const data = query.data;
  useEffect(() => {
    if (data) {
      setName(data.name);
      setTimezone(data.timezone);
    }
  }, [data]);
  if (!data) return <p className="text-muted-foreground">…</p>;
  const dirty = name !== data.name || timezone !== data.timezone;

  return (
    <>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await saveBusinessSettings({ data: { name: name.trim(), timezone } });
            toast.success(b.saved);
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
