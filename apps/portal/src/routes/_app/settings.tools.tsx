import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Wrench } from "lucide-react";
import { SettingsSection } from "../../components/patterns/settings";
import { Badge } from "../../components/ui/badge";
import { setupMessages as m } from "../../messages/setup";
import { getBusinessSettings } from "../../server/fns";

export const Route = createFileRoute("/_app/settings/tools")({
  component: Tools,
});

/** Which tools the platform makes available to this business. Each Knowledge version turns them on. */
function Tools() {
  const t = m.tools;
  const { shell } = Route.useRouteContext();
  const query = useQuery({ queryKey: ["business", shell.active?.tenantId], queryFn: () => getBusinessSettings() });
  return (
    <SettingsSection
      title={t.title}
      description={t.description}
      testId="tools-settings"
      footer={
        <Link to="/context" className="text-sm font-medium text-primary hover:underline">
          {t.manage}
        </Link>
      }
    >
      <ul className="divide-y divide-border rounded-md border border-border">
        {query.data?.tools.map((tool) => (
          <li key={tool.name} className="flex items-center gap-3 px-3 py-2.5">
            <span className="flex size-8 items-center justify-center rounded-md bg-muted" aria-hidden>
              <Wrench className="size-4 text-muted-foreground" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-mono text-sm">{tool.name}</div>
              <div className="text-xs text-muted-foreground">{tool.label}</div>
            </div>
            <Badge tone={tool.available ? "ok" : "neutral"}>{tool.available ? t.available : t.unavailable}</Badge>
          </li>
        ))}
      </ul>
    </SettingsSection>
  );
}
