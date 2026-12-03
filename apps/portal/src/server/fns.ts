// Server functions used by the pages. Each one re-checks the session and membership.
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { auth } from "./auth";
import { listCalls } from "./calls";
import { currentUser } from "./session";

export const getShell = createServerFn({ method: "GET" }).handler(async () => {
  const me = await currentUser(getRequest());
  if (!me) return null;
  return { email: me.email, memberships: me.memberships, active: me.active };
});

export const setActiveBusiness = createServerFn({ method: "POST" })
  .validator(z.object({ tenantId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const request = getRequest();
    const me = await currentUser(request);
    if (!me?.memberships.some((m) => m.tenantId === data.tenantId)) throw new Error("Not a member of that business");
    await auth.api.setActiveOrganization({ headers: request.headers, body: { organizationId: data.tenantId } });
    return { ok: true };
  });

export const callFiltersSchema = z.object({
  status: z.enum(["ringing", "live", "ended", "failed", "abandoned"]).optional().catch(undefined),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
  // The router parses ?q=1234 as a number; searching by last digits must still work.
  q: z
    .preprocess((v) => (typeof v === "number" ? String(v) : v), z.string().trim().max(100))
    .optional()
    .catch(undefined),
});
export type CallFiltersInput = z.infer<typeof callFiltersSchema>;

export const getCalls = createServerFn({ method: "GET" })
  .validator(callFiltersSchema)
  .handler(async ({ data }) => {
    const me = await currentUser(getRequest());
    if (!me?.active) throw new Error("Sign in first");
    const rows = await listCalls(me.active.tenantId, { ...data, q: data.q || undefined });
    return rows.map((r) => ({
      ...r,
      startedAt: r.startedAt.toISOString(),
      durationSeconds: r.endedAt ? Math.max(0, Math.round((r.endedAt.getTime() - r.startedAt.getTime()) / 1000)) : null,
      endedAt: undefined,
    }));
  });
