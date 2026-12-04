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
  return (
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
  );
}
