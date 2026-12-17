// Self-serve sign-up controls (billing plan B13): open to everyone, or invite codes only (default).
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { getSignupAdmin, saveSignupAdmin } from "../../server/fns";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { Label } from "../ui/label";
import { Switch } from "../ui/switch";
import { Textarea } from "../ui/input";
import { toast } from "../ui/toaster";

export function SignupSettings() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["console", "signup"], queryFn: () => getSignupAdmin() });
  const [enabled, setEnabled] = useState(false);
  const [codes, setCodes] = useState("");
  useEffect(() => {
    if (query.data) {
      setEnabled(query.data.settings.enabled);
      setCodes(query.data.settings.inviteCodes.join("\n"));
    }
  }, [query.data]);
  const d = query.data;
  if (!d) return null;
  return (
    <Card className="space-y-3 p-4" data-testid="signup-settings">
      <div>
        <h2 className="text-sm font-semibold">Self-serve sign-up</h2>
        <p className="text-sm text-muted-foreground">
          At /sign-up a business creates its own account after confirming its email, then goes through the wizard and starts a free trial. Limits: 5 requests per hour per IP address, 3 per email per day, one account per email, one trial per email domain (per address for webmail) and per phone number.
        </p>
      </div>
      {!d.trialAvailable && (
        <p className="text-sm font-medium">Self-serve signup is unavailable until a public trial plan and checkout are ready. Invite codes cannot override this. Add pilots from the business console.</p>
      )}
      <label className="flex items-center gap-2 text-sm">
        <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="Open to everyone" />
        Open to everyone (off: invite codes only)
      </label>
      <div className="space-y-1.5">
        <Label htmlFor="invite-codes" className="block">
          Invite codes, one per line (share as /sign-up?code=…)
        </Label>
        <Textarea id="invite-codes" className="min-h-20 w-full font-mono text-xs" value={codes} onChange={(e) => setCodes(e.target.value)} />
      </div>
      <Button
        size="sm"
        onClick={async () => {
          try {
            await saveSignupAdmin({ data: { enabled, inviteCodes: codes.split("\n").map((c) => c.trim()).filter(Boolean) } });
            toast.success("Saved");
            await queryClient.invalidateQueries({ queryKey: ["console", "signup"] });
          } catch (error) {
            toast.error((error as Error).message);
          }
        }}
      >
        Save
      </Button>
      <div>
        <h3 className="mb-1 text-xs font-semibold text-muted-foreground">Recent requests</h3>
        {d.requests.length === 0 ? (
          <p className="text-sm text-muted-foreground">None yet.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {d.requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{r.businessName}</span>
                <span className="text-muted-foreground">{r.email}</span>
                {r.verifiedAt ? <Badge tone="ok">Created</Badge> : <Badge tone="neutral">Waiting for email</Badge>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
