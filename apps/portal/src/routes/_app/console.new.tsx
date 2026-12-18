import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import { Input, Select } from "../../components/ui/input";
import { adminMessages as m } from "../../messages/admin";
import { createAdminBusiness, getPlans } from "../../server/fns";

export const Route = createFileRoute("/_app/console/new")({
  component: NewBusiness,
});

function NewBusiness() {
  const partner = Route.useRouteContext().shell.platformRole==="partner";
  const c = m.create;
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ id: "", name: "", timezone: "America/Cancun", phone: "", ownerEmail: "", planKey: "piloto" });
  const plans = useQuery({ queryKey: ["console", "plans"], queryFn: () => getPlans(), enabled: !partner });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const field = (key: keyof typeof form, label: string, type = "text") => (
    <label className="block space-y-1">
      <span className="text-sm">{label}</span>
      <Input type={type} required value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="w-full" name={key} />
    </label>
  );
  return (
    <form
      className="max-w-md space-y-3"
      data-testid="new-business"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMessage("");
        try {
          const result = await createAdminBusiness({ data: form });
          setMessage(result.pending?"Submitted for technical review. No number or access has been assigned.":c.created(form.name) + (result.welcomed ? "" : " Welcome email failed. Ask the owner to request a link on the sign-in page."));
          await queryClient.invalidateQueries({ queryKey: ["admin"] });
        } catch (error) {
          setMessage((error as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h1 className="text-xl font-semibold">{m.tabs.new}</h1>
      <p className="text-sm text-muted-foreground">{partner?"Prepare a free pilot. Technical review verifies the number and customer email before creating the business and sending a welcome email.":c.intro}</p>
      {field("id", c.fields.id)}
      {field("name", c.fields.name)}
      {field("timezone", c.fields.timezone)}
      {field("phone", c.fields.phone, "tel")}
      <p className="text-xs text-muted-foreground">Use the dedicated AI destination assigned to this business. Enter the public customer line separately in setup. For an existing pilot, open All businesses instead.</p>
      {field("ownerEmail", c.fields.ownerEmail, "email")}
      {!partner && <label className="block space-y-1">
        <span className="text-sm">Plan</span>
        <Select name="planKey" className="w-full" value={form.planKey} onChange={(e) => setForm({ ...form, planKey: e.target.value })}>
          {plans.data?.plans
            .filter((p) => p.active && (p.key === "piloto" || (!p.placeholder && Number(p.priceMxn) > 0)))
            .map((p) => (
              <option key={p.key} value={p.key}>
                {p.key === "piloto" ? `${p.name} — pilot, no charge` : `${p.name} — the owner starts it (free trial first)`}
              </option>
            ))}
        </Select>
        <span className="block text-xs text-muted-foreground">Nothing is charged here. The owner gets a welcome email with a sign-in link, and a Getting started checklist in their portal.</span>
      </label>}
      <Button type="submit" disabled={busy}>
        {partner?"Submit for approval":c.save}
      </Button>
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
    </form>
  );
}
