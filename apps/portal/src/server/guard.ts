// Access checks shared by server functions and the live streams (P3).
import { findCallTenant } from "./calls";
import { callAssignee } from "./follow-ups";
import { tenantsWhere, type PortalUser } from "./session";

/**
 * The business a call belongs to, if the user may read it: anyone with calls:read_transcript in
 * that business, or Staff when the call's follow-up is assigned to them. Null means "not found".
 */
export async function readableCallTenant(me: PortalUser, callId: string): Promise<string | null> {
  const full = await findCallTenant(callId, tenantsWhere(me, "calls:read_transcript"));
  if (full) return full;
  const assignedOnly = await findCallTenant(callId, tenantsWhere(me, "follow_ups:read_assigned"));
  if (assignedOnly && (await callAssignee(assignedOnly, callId)) === me.email) return assignedOnly;
  return null;
}
