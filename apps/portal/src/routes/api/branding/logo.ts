import { createFileRoute } from "@tanstack/react-router";
import { eq } from "drizzle-orm";
import { schema, withAdmin } from "@vap/db";
import { pool } from "../../../server/db";
import { currentUser } from "../../../server/session";

/**
 * A business's logo (P11) as an image, so the shell carries only a short cache key, not the
 * image itself. Members of the business and platform staff who can view it may load it.
 */
export const Route = createFileRoute("/api/branding/logo")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const me = await currentUser(request);
        const tenantId = new URL(request.url).searchParams.get("t") ?? "";
        if (!me || !me.memberships.some((m) => m.tenantId === tenantId)) return new Response("Not found", { status: 404 });
        const [row] = await withAdmin(pool, (db) => db.select({ logo: schema.tenants.logoData }).from(schema.tenants).where(eq(schema.tenants.id, tenantId)));
        const match = row?.logo?.match(/^data:(image\/(?:png|jpeg|webp|svg\+xml));base64,(.+)$/);
        if (!match) return new Response("Not found", { status: 404 });
        return new Response(Buffer.from(match[2]!, "base64"), {
          headers: {
            "Content-Type": match[1]!,
            "Cache-Control": "private, max-age=86400",
            // An SVG logo is shown as an image only; never run anything inside it.
            "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
            "X-Content-Type-Options": "nosniff",
          },
        });
      },
    },
  },
});
