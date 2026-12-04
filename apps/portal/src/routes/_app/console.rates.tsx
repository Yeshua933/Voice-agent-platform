import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import { Input, Select } from "../../components/ui/input";
import { TBody, THead, Table, Td, Th, Tr } from "../../components/ui/table";
import { adminMessages as m } from "../../messages/admin";
import { createAdminRate, getAdminRates } from "../../server/fns";

export const Route = createFileRoute("/_app/console/rates")({
  component: Rates,
});

function Rates() {
  const r = m.rates;
  const c = r.columns;
  const queryClient = useQueryClient();
  const rates = useQuery({ queryKey: ["admin", "rates"], queryFn: () => getAdminRates() });
  const [form, setForm] = useState({ provider: "openai", sku: "", unit: "1M tokens", usdPerUnit: "", effectiveFrom: new Date().toISOString().slice(0, 10), sourceUrl: "" });
  const [message, setMessage] = useState("");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");
    try {
      await createAdminRate({ data: { ...form, unit: form.unit as "1M tokens" | "minute" | "month", sourceUrl: form.sourceUrl || null } });
      setMessage(r.saved);
      setForm({ ...form, sku: "", usdPerUnit: "" });
      await queryClient.invalidateQueries({ queryKey: ["admin", "rates"] });
    } catch (error) {
      setMessage((error as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">{m.tabs.rates}</h1>
      <p className="text-sm text-muted-foreground">{r.intro}</p>
      <Table data-testid="admin-rates">
        <THead>
          <Tr>
            {[c.provider, c.sku, c.unit, c.price, c.from, c.to, c.source].map((h) => (
              <Th key={h}>{h}</Th>
            ))}
          </Tr>
        </THead>
        <TBody>
          {rates.data?.map((x) => (
            <Tr key={x.id}>
              <Td>{x.provider}</Td>
              <Td className="font-mono text-xs">{x.sku}</Td>
              <Td>{x.unit}</Td>
              <Td className="tabular-nums">${Number(x.usdPerUnit)}</Td>
              <Td>{x.effectiveFrom}</Td>
              <Td>{x.effectiveTo ?? <span className="text-ok">{r.current}</span>}</Td>
              <Td className="max-w-48 truncate text-xs">
                {x.sourceUrl ? (
                  <a href={x.sourceUrl} className="text-primary hover:underline" rel="noreferrer" target="_blank">
                    {new URL(x.sourceUrl).hostname}
                  </a>
                ) : (
                  "—"
                )}
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
      <form onSubmit={save} className="flex flex-wrap items-end gap-2" aria-label={r.add} data-testid="add-rate">
        <h2 className="w-full font-medium">{r.add}</h2>
        <Input aria-label={c.provider} value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })} className="w-24" />
        <Input aria-label={c.sku} placeholder="gpt-5-mini/text_input" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="w-56" />
        <Select aria-label={c.unit} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
          <option>1M tokens</option>
          <option>minute</option>
          <option>month</option>
        </Select>
        <Input aria-label={c.price} placeholder="0.25" value={form.usdPerUnit} onChange={(e) => setForm({ ...form, usdPerUnit: e.target.value })} className="w-24" />
        <Input aria-label={c.from} type="date" value={form.effectiveFrom} onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })} />
        <Input aria-label={c.source} placeholder="https://…" value={form.sourceUrl} onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })} className="w-56" />
        <Button type="submit">{r.save}</Button>
        {message && <span className="text-sm" role="status">{message}</span>}
      </form>
    </div>
  );
}
