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
import { BUSINESS_ROLES, ROLE_LABELS } from "../../lib/access";
import { setupMessages as m } from "../../messages/setup";
import { changeMemberRole, getTeam, inviteMember, removeTeamMember } from "../../server/fns";

export const Route = createFileRoute("/_app/settings/team")({
  component: Team,
});

type Member = Awaited<ReturnType<typeof getTeam>>["members"][number];

function Team() {
  const t = m.team;
  const { shell } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const team = useQuery({ queryKey: ["team", shell.active?.tenantId], queryFn: () => getTeam() });
  const [inviting, setInviting] = useState(false);
  const [removing, setRemoving] = useState<Member | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["team"] });
  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn();
      if (ok) toast.success(ok);
      await refresh();
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    }
  };
  const data = team.data;
  const roles = BUSINESS_ROLES.filter((r) => r !== "owner" || data?.iAmOwner);

  return (
    <>
      <SettingsSection
        title={t.title}
        description={t.description}
        testId="team"
        footer={
          <Button onClick={() => setInviting(true)} data-testid="invite">
            <UserPlus />
            {t.invite}
          </Button>
        }
      >
        <div className="overflow-hidden rounded-md border border-border">
          <ul className="divide-y divide-border">
            {data?.members.map((p) => {
              const isMe = p.email.toLowerCase() === data.me.toLowerCase();
              const locked = isMe || (p.role === "owner" && !data.iAmOwner);
              return (
                <li key={p.memberId} className="flex flex-wrap items-center gap-3 px-3 py-2.5" data-testid="team-member">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold" aria-hidden>
                    {p.email.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      <span className="truncate">{p.email}</span>
                      {isMe && <Badge tone="info">{t.you}</Badge>}
                      {!p.active && <Badge tone="neutral">{t.pending}</Badge>}
                    </div>
                    <div className="text-xs text-muted-foreground">{t.roleHelp[p.role] ?? ""}</div>
                  </div>
                  {locked ? (
                    <Badge tone="outline">{ROLE_LABELS[p.role as keyof typeof ROLE_LABELS] ?? p.role}</Badge>
                  ) : (
                    <>
                      <Select
                        aria-label={`${t.role}: ${p.email}`}
                        className="h-8"
                        value={p.role}
                        onChange={(e) => void run(() => changeMemberRole({ data: { memberId: p.memberId, role: e.target.value as (typeof roles)[number] } }), t.changed)}
                      >
                        {(roles.includes(p.role as (typeof roles)[number]) ? roles : [p.role, ...roles]).map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r as keyof typeof ROLE_LABELS] ?? r}
                          </option>
                        ))}
                      </Select>
                      <Button variant="ghost" size="sm" onClick={() => setRemoving(p)}>
                        {t.remove}
                      </Button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </SettingsSection>

      <InviteDialog open={inviting} onOpenChange={setInviting} roles={roles} onInvite={(email, role) => run(() => inviteMember({ data: { email, role } }), t.added(email))} />

      <Dialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
        <DialogContent>
          <DialogTitle>{removing ? t.removeTitle(removing.email) : ""}</DialogTitle>
          <DialogDescription>{t.removeHelp}</DialogDescription>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setRemoving(null)}>
              {m.common.cancel}
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                if (removing && (await run(() => removeTeamMember({ data: { memberId: removing.memberId } })))) setRemoving(null);
              }}
            >
              {t.remove}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function InviteDialog({
  open,
  onOpenChange,
  roles,
  onInvite,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  roles: readonly string[];
  onInvite: (email: string, role: (typeof BUSINESS_ROLES)[number]) => Promise<boolean>;
}) {
  const t = m.team;
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<(typeof BUSINESS_ROLES)[number]>("viewer");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>{t.inviteTitle}</DialogTitle>
        <DialogDescription>{t.inviteHelp}</DialogDescription>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const ok = await onInvite(email.trim(), role);
            setBusy(false);
            if (ok) {
              setEmail("");
              setRole("viewer");
              onOpenChange(false);
            }
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="invite-email">{t.email}</Label>
            <Input id="invite-email" type="email" required className="w-full" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t.emailPlaceholder} autoFocus />
          </div>
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">{t.role}</legend>
            {roles.map((r) => (
              <label key={r} className="flex cursor-pointer items-start gap-3 rounded-md border border-border p-2.5 has-[:checked]:border-primary has-[:checked]:bg-primary-soft">
                <input type="radio" name="role" value={r} checked={role === r} onChange={() => setRole(r as typeof role)} className="mt-1 accent-[var(--primary)]" />
                <span>
                  <span className="block text-sm font-medium">{ROLE_LABELS[r as keyof typeof ROLE_LABELS]}</span>
                  <span className="block text-xs text-muted-foreground">{t.roleHelp[r]}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <DialogFooter>
            <Button type="submit" disabled={busy || !email.trim()}>
              {t.add}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
