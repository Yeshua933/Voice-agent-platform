import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Lock } from "lucide-react";
import { SettingsSection } from "../../components/patterns/settings";
import { Badge } from "../../components/ui/badge";
import { TBody, THead, Table, Td, Th, Tr } from "../../components/ui/table";
import { devMessages } from "../../messages/console";
import { getConfig } from "../../server/fns";

/** Configuration (P10): which settings are set; secrets only say "set", never their value. */
export const Route = createFileRoute("/_app/console/config")({
  component: Config,
});

function Config() {
  const c = devMessages.config;
  const query = useQuery({ queryKey: ["console", "config"], queryFn: () => getConfig() });
  const data = query.data;
  return (
    <section className="max-w-4xl space-y-4" data-testid="config">
      <div>
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold">{c.title}</h1>
          {data && <Badge tone={data.environment === "production" ? "live" : "info"}>{c.environment(data.environment)}</Badge>}
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{c.intro}</p>
      </div>
      <Table>
        <THead>
          <Tr>
            <Th>{c.columns.name}</Th>
            <Th>{c.columns.value}</Th>
            <Th>{c.columns.default}</Th>
          </Tr>
        </THead>
        <TBody>
          {data?.settings.map((s) => (
            <Tr key={s.name} data-testid="config-row">
              <Td>
                <code className="text-xs">{s.name}</code>
              </Td>
              <Td>
                {s.secret && <Lock className="mr-1.5 inline size-3.5 text-muted-foreground" aria-label={c.secret} />}
                {s.value ?? <span className="text-muted-foreground">{c.notSet}</span>}
              </Td>
              <Td className="text-muted-foreground">{s.fallback ?? "—"}</Td>
            </Tr>
          ))}
        </TBody>
      </Table>
      {data && (
        <div className="grid gap-4 md:grid-cols-2">
          <SettingsSection title={c.versions}>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              {Object.entries(data.versions).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
          </SettingsSection>
          <SettingsSection title={c.migrations}>
            <p className="text-sm">{c.applied(data.migrations.applied, data.migrations.lastAt)}</p>
          </SettingsSection>
        </div>
      )}
    </section>
  );
}
