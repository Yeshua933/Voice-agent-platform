import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { UserPlus } from "lucide-react";
import { useState } from "react";
import { SettingsSection } from "../../components/patterns/settings";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "../../components/ui/dialog";
import { Input, Select } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { toast } from "../../components/ui/toaster";
import { PLATFORM_ROLES, ROLE_LABELS, type PlatformRole } from "../../lib/access";
import { accessMessages } from "../../messages/console";
import { getPlatformTeam, removePlatformStaff, savePlatformStaff } from "../../server/fns";

/** Platform team (P9): who works on the platform and their platform role. Every change is audited. */
export const Route = createFileRoute("/_app/console/team")({
  component: Team,
});

function Team() {
  const t = accessMessages.team;
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["console", "staff"], queryFn: () => getPlatformTeam() });
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<PlatformRole>("support");
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      toast.success(t.saved);
      await queryClient.invalidateQueries({ queryKey: ["console", "staff"] });
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    }
  };
  const data = query.data;
  return (
    <section className="max-w-4xl space-y-4">
      <h1 className="text-xl font-semibold">{t.title}</h1>
      <SettingsSection
        title={t.title}
        description={t.intro}
        testId="platform-team"
        footer={
          <Button onClick={() => setAdding(true)} data-testid="add-staff">
            <UserPlus />
            {t.add}
          </Button>
        }
      >
        <ul className="divide-y divide-border rounded-md border border-border">
          {data?.staff.map((s) => {
            const isMe = s.email === data.me;
            return (
              <li key={s.email} className="flex flex-wrap items-center gap-3 px-3 py-2.5" data-testid="staff-row">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <span className="truncate">{s.email}</span>
                    {isMe && <Badge tone="info">{t.you}</Badge>}
                  </div>
                  <div className="text-xs text-muted-foreground">{t.roleHelp[s.role]}</div>
                </div>
                {isMe ? (
                  <Badge tone="outline">{ROLE_LABELS[s.role]}</Badge>
                ) : (
                  <>
                    <Select aria-label={`${t.role}: ${s.email}`} className="h-8" value={s.role} onChange={(e) => void run(() => savePlatformStaff({ data: { email: s.email, role: e.target.value as PlatformRole } }))}>
                      {PLATFORM_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </Select>
                    <Button variant="ghost" size="sm" onClick={() => setRemoving(s.email)}>
                      {t.remove}
                    </Button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </SettingsSection>

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent>
          <DialogTitle>{t.addTitle}</DialogTitle>
          <DialogDescription>{t.intro}</DialogDescription>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await run(() => savePlatformStaff({ data: { email: email.trim(), role } }))) {
                setAdding(false);
                setEmail("");
              }
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="staff-email">{t.email}</Label>
              <Input id="staff-email" type="email" required className="w-full" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
            </div>
            <fieldset className="space-y-1.5">
              <legend className="text-sm font-medium">{t.role}</legend>
              {PLATFORM_ROLES.map((r) => (
                <label key={r} className="flex cursor-pointer items-start gap-3 rounded-md border border-border p-2.5 has-[:checked]:border-primary has-[:checked]:bg-primary-soft">
                  <input type="radio" name="platform-role" value={r} checked={role === r} onChange={() => setRole(r)} className="mt-1 accent-[var(--primary)]" />
                  <span>
                    <span className="block text-sm font-medium">{ROLE_LABELS[r]}</span>
                    <span className="block text-xs text-muted-foreground">{t.roleHelp[r]}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <DialogFooter>
              <Button type="submit" disabled={!email.trim()}>
                {t.save}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
        <DialogContent>
          <DialogTitle>{removing ? t.removeTitle(removing) : ""}</DialogTitle>
          <DialogDescription>{t.removeHelp}</DialogDescription>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setRemoving(null)}>
              {t.cancel}
            </Button>
            <Button variant="destructive" onClick={async () => removing && (await run(() => removePlatformStaff({ data: { email: removing } }))) && setRemoving(null)}>
              {t.remove}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
