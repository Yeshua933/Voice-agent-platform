// Production entry: run the built portal as one long-lived Node server.
// It must stay long-lived (not serverless): it keeps the Postgres LISTEN connection and
// the open Server-Sent Event streams. Build first with `npm run build -w apps/portal`.
import { serve } from "srvx";
import { staticMiddleware } from "srvx/static";
import handler from "./dist/server/server.js";

serve({
  port: Number(process.env.PORTAL_PORT ?? 3300),
  hostname: process.env.PORTAL_HOST ?? "127.0.0.1",
  middleware: [staticMiddleware({ dir: "dist/client", immutable: true, maxAge: 31536000 })],
  fetch: (request) => handler.fetch(request),
});
