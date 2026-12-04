import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { SettingsSection } from "../../components/patterns/settings";
import { Badge } from "../../components/ui/badge";
import { TBody, THead, Table, Td, Th, Tr } from "../../components/ui/table";
import { setupMessages as m } from "../../messages/setup";
import { getBusinessSettings } from "../../server/fns";
import { currentLocale } from "../../lib/i18n";

export const Route = createFileRoute("/_app/settings/numbers")({
  component: Numbers,
});

function Numbers() {
  const n = m.numbers;
  const { shell } = Route.useRouteContext();
  const query = useQuery({ queryKey: ["business", shell.active?.tenantId], queryFn: () => getBusinessSettings() });
  const numbers = query.data?.numbers ?? [];
  const active = numbers.find((x) => x.active)?.e164;
  const f = n.forwarding;
  return (
    <>
    <SettingsSection title={n.title} description={n.description} footer={<span className="mr-auto text-xs text-muted-foreground">{n.note}</span>} testId="numbers">
      {numbers.length === 0 ? (
        <p className="text-sm text-muted-foreground">{n.none}</p>
      ) : (
        <Table>
          <THead>
            <Tr>
              <Th>{n.columns.number}</Th>
              <Th>{n.columns.label}</Th>
              <Th>{n.columns.status}</Th>
              <Th>{n.columns.added}</Th>
            </Tr>
          </THead>
          <TBody>
            {numbers.map((x) => (
              <Tr key={x.e164}>
                <Td className="font-medium tabular-nums">{x.e164}</Td>
                <Td className="text-muted-foreground">{x.label ?? "—"}</Td>
                <Td>
                  <Badge tone={x.active ? "ok" : "neutral"}>{x.active ? n.active : n.inactive}</Badge>
                </Td>
                <Td className="text-muted-foreground">{new Date(x.createdAt).toLocaleDateString(currentLocale(), { dateStyle: "medium" })}</Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      )}
    </SettingsSection>
    {/* B12: how calls reach the agent (gate G5 default: numbers are assigned by the platform). */}
    <SettingsSection title={f.title} description={f.description} testId="forwarding">
      {active ? (
        <div className="space-y-3 text-sm">
          <p className="text-base font-semibold tabular-nums">{f.yourNumber(active)}</p>
          <p>{f.publish}</p>
          <div className="space-y-1">
            <p className="font-medium">{f.forwardTitle}</p>
            <ul className="list-disc space-y-0.5 pl-5 font-mono text-[13px]">
              <li>{f.whenUnanswered(active)}</li>
              <li>{f.whenBusy(active)}</li>
              <li>{f.always(active)}</li>
              <li>{f.cancel}</li>
            </ul>
          </div>
          <p>{f.landline}</p>
          <p className="text-xs text-muted-foreground">{f.caveat}</p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{f.none}</p>
      )}
    </SettingsSection>
    </>
  );
}
