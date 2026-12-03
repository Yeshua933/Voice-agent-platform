import { auth } from "./auth";

/** The signed-in user and the businesses (tenant IDs) they belong to, or null. */
export async function currentUser(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return null;
  const orgs = await auth.api.listOrganizations({ headers: request.headers });
  return { user: session.user, tenantIds: orgs.map((o) => o.id) };
}
