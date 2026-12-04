import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { adminMessages as m } from "../../messages/admin";
import { createAdminBusiness } from "../../server/fns";

export const Route = createFileRoute("/_app/console/new")({
  component: NewBusiness,
});

function NewBusiness() {
  const c = m.create;
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ id: "", name: "", timezone: "America/Cancun", phone: "", ownerEmail: "" });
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
          await createAdminBusiness({ data: form });
          setMessage(c.created(form.name));
          await queryClient.invalidateQueries({ queryKey: ["admin"] });
        } catch (error) {
          setMessage((error as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h1 className="text-xl font-semibold">{m.tabs.new}</h1>
      <p className="text-sm text-muted-foreground">{c.intro}</p>
      {field("id", c.fields.id)}
      {field("name", c.fields.name)}
      {field("timezone", c.fields.timezone)}
      {field("phone", c.fields.phone, "tel")}
      {field("ownerEmail", c.fields.ownerEmail, "email")}
      <Button type="submit" disabled={busy}>
        {c.save}
      </Button>
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
    </form>
  );
}
