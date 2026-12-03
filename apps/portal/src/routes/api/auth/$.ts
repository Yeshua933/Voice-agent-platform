import { createFileRoute } from "@tanstack/react-router";
import { auth } from "../../../server/auth";

// Better Auth's own endpoints: magic link request and verify, session, organizations.
export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => auth.handler(request),
      POST: ({ request }) => auth.handler(request),
    },
  },
});
