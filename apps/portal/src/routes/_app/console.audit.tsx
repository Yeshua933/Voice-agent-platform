import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { FilterChips, type FilterChip } from "../../components/patterns/data-list";
import { Input, Select } from "../../components/ui/input";
import { TBody, THead, Table, Td, Th, Tr } from "../../components/ui/table";
import { accessMessages } from "../../messages/console";
import { auditFilterSchema, getAuditLog } from "../../server/fns";

/** Audit log (P9): every console write and every view-as, filterable, never editable. Filters live in the URL. */
export const Route = createFileRoute("/_app/console/audit")({
  validateSearch: auditFilterSchema,
  component: Audit,
});

function useDebounced(value: string, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function Audit() {
  const a = accessMessages.audit;
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const [who, setWho] = useState(search.who ?? "");
  const [action, setAction] = useState(search.action ?? "");
  const whoD = useDebounced(who);
  const actionD = useDebounced(action);
  useEffect(() => {
    if ((search.who ?? "") !== whoD || (search.action ?? "") !== actionD) void navigate({ search: (s) => ({ ...s, who: whoD || undefined, action: actionD || undefined }), replace: true });
  }, [whoD, actionD, search.who, search.action, navigate]);
  const set = (patch: Partial<typeof search>) => void navigate({ search: (s) => ({ ...s, ...patch }) });
  const query = useQuery({ queryKey: ["console", "audit-log", search], queryFn: () => getAuditLog({ data: search }), placeholderData: keepPreviousData });
  const data = query.data;
  const businessName = (id?: string) => data?.businesses.find((b) => b.id === id)?.name ?? id;

  const chips: FilterChip[] = [];
  if (search.who) chips.push({ id: "who", label: `${a.who}: ${search.who}`, onClear: () => (setWho(""), set({ who: undefined })) });
  if (search.tenantId) chips.push({ id: "tenant", label: `${a.business}: ${businessName(search.tenantId)}`, onClear: () => set({ tenantId: undefined }) });
  if (search.action) chips.push({ id: "action", label: `${a.action}: ${search.action}`, onClear: () => (setAction(""), set({ action: undefined })) });
  if (search.from) chips.push({ id: "from", label: `${a.from} ${search.from}`, onClear: () => set({ from: undefined }) });
  if (search.to) chips.push({ id: "to", label: `${a.to} ${search.to}`, onClear: () => set({ to: undefined }) });

  return (
    <section className="space-y-4" data-testid="audit-log">
      <div>
        <div className="flex items-baseline gap-3">
          <h1 className="text-xl font-semibold">{a.title}</h1>
          {data && <span className="text-sm text-muted-foreground">{a.shown(data.rows.length)}</span>}
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{a.intro}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input className="w-48" placeholder={a.who} aria-label={a.who} value={who} onChange={(e) => setWho(e.target.value)} />
        <Select aria-label={a.business} value={search.tenantId ?? ""} onChange={(e) => set({ tenantId: e.target.value || undefined })}>
          <option value="">{a.anyBusiness}</option>
          {data?.businesses.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
        <Input className="w-48" placeholder={a.action} aria-label={a.action} value={action} onChange={(e) => setAction(e.target.value)} />
        <label className="flex items-center gap-1.5 text-sm text-muted-foreground">
          {a.from}
          <Input type="date" className="w-36" value={search.from ?? ""} onChange={(e) => set({ from: e.target.value || undefined })} />
        </label>
        <label className="flex items-center gap-1.5 text-sm text-muted-foreground">
          {a.to}
          <Input type="date" className="w-36" value={search.to ?? ""} onChange={(e) => set({ to: e.target.value || undefined })} />
        </label>
      </div>
      <FilterChips chips={chips} clearLabel="Remove filter" clearAllLabel="Clear all" onClearAll={() => (setWho(""), setAction(""), void navigate({ search: {} }))} />
      <Table>
        <THead>
          <Tr>
            <Th>{a.columns.when}</Th>
            <Th>{a.columns.who}</Th>
            <Th>{a.columns.business}</Th>
            <Th>{a.columns.action}</Th>
          </Tr>
        </THead>
        <TBody>
          {data?.rows.length === 0 && (
            <Tr>
              <Td colSpan={4} className="py-8 text-center text-muted-foreground">
                {a.none}
              </Td>
            </Tr>
          )}
          {data?.rows.map((r) => (
            <Tr key={r.id} data-testid="audit-row">
              <Td className="whitespace-nowrap text-muted-foreground">{new Date(r.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" })}</Td>
              <Td>{r.who}</Td>
              <Td>
                {r.tenant_id ? (
                  <Link to="/console/businesses/$tenantId" params={{ tenantId: r.tenant_id }} className="hover:text-primary hover:underline">
                    {r.tenant_name ?? r.tenant_id}
                  </Link>
                ) : (
                  <span className="text-muted-foreground">{a.platformWide}</span>
                )}
              </Td>
              <Td>
                <code className="break-all text-xs">{r.action}</code>
                {r.prior && <details><summary className="cursor-pointer">Change history</summary>
                  <div className="max-w-md whitespace-pre-wrap break-words text-xs">Before<br/>{r.prior}<br/>After<br/>{r.result}</div>
                </details>}
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
    </section>
  );
}
