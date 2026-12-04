import { createFileRoute } from "@tanstack/react-router";
import type { CallNotification } from "@vap/db";
import { listener } from "../../server/listener";
import { can, currentUser } from "../../server/session";

/**
 * Server-Sent Events for the active business: "something changed on call X" (a new line,
 * a status change or a cost change). Carries IDs only; the page re-fetches what it shows.
 * Used to keep the call list fresh. Membership is checked on every (re)connect.
 */
export const Route = createFileRoute("/api/live")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const me = await currentUser(request);
        if (!me?.active) return new Response("Sign in first", { status: 401 });
        if (!(["calls:read", "follow_ups:read", "follow_ups:read_assigned"] as const).some((p) => can(me, p))) return new Response("Not found", { status: 404 });
        const tenantId = me.active.tenantId;
        const encoder = new TextEncoder();
        let cleanup = () => {};
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            let closed = false;
            const send = (text: string) => {
              if (closed) return;
              try {
                controller.enqueue(encoder.encode(text));
              } catch {
                cleanup();
              }
            };
            const onNotification = (n: CallNotification) => {
              if (n.tenant_id === tenantId) send(`event: call\ndata: ${JSON.stringify({ callId: n.call_id, kind: n.kind })}\n\n`);
            };
            // After the database connection comes back, notifications may have been missed: refresh everything.
            const onReconnect = () => send(`event: resync\ndata: {}\n\n`);
            const heartbeat = setInterval(() => send(": keep-alive\n\n"), 15_000);
            cleanup = () => {
              if (closed) return;
              closed = true;
              clearInterval(heartbeat);
              listener.off("notification", onNotification);
              listener.off("reconnect", onReconnect);
              try {
                controller.close();
              } catch {
                // already closed
              }
            };
            request.signal.addEventListener("abort", () => cleanup());
            send("retry: 2000\n\n");
            listener.on("notification", onNotification);
            listener.on("reconnect", onReconnect);
          },
          cancel() {
            cleanup();
          },
        });
        return new Response(stream, {
          headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" },
        });
      },
    },
  },
});
