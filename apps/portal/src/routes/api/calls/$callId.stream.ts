import { createFileRoute } from "@tanstack/react-router";
import type { CallNotification } from "@vap/db";
import { callStatus, linesAfter, toolsFor } from "../../../server/calls";
import { readableCallTenant } from "../../../server/guard";
import { listener } from "../../../server/listener";
import { currentUser } from "../../../server/session";

/**
 * Server-Sent Events for one call's transcript.
 * - Resumes after the browser's Last-Event-ID (the last seq it saw), so a reconnect after a
 *   network drop or a server restart shows no missing or repeated lines.
 * - Each NOTIFY carries only IDs; this route re-reads the rows with the tenant checked.
 * - The permission check (readableCallTenant) runs on every (re)connect.
 */
export const Route = createFileRoute("/api/calls/$callId/stream")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const me = await currentUser(request);
        if (!me) return new Response("Sign in first", { status: 401 });
        const tenantId = await readableCallTenant(me, params.callId);
        if (!tenantId) return new Response("Not found", { status: 404 });

        const resumeFrom = Number(request.headers.get("last-event-id") ?? new URL(request.url).searchParams.get("after") ?? 0);
        let lastSeq = Number.isFinite(resumeFrom) && resumeFrom > 0 ? resumeFrom : 0;
        const encoder = new TextEncoder();
        let closed = false;
        let chain: Promise<void> = Promise.resolve();
        let cleanup = () => {};

        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            // Never throws: a write after the browser left just ends this stream.
            const send = (text: string) => {
              if (closed) return;
              try {
                controller.enqueue(encoder.encode(text));
              } catch {
                cleanup();
              }
            };
            // Writes run one at a time so lines go out in seq order.
            const queue = (work: () => Promise<void>) => {
              chain = chain.then(() => (closed ? undefined : work())).catch((error: Error) => console.error(`Stream ${params.callId}: ${error.message}`));
            };
            const sendNewLines = async () => {
              for (const line of await linesAfter(tenantId, params.callId, lastSeq)) {
                lastSeq = line.seq;
                send(`id: ${line.seq}\nevent: line\ndata: ${JSON.stringify(line)}\n\n`);
              }
            };
            const sendStatus = async () => {
              const status = await callStatus(tenantId, params.callId);
              if (status) send(`event: status\ndata: ${JSON.stringify(status)}\n\n`);
            };
            const sendTools = async () => {
              send(`event: tools\ndata: ${JSON.stringify(await toolsFor(tenantId, params.callId))}\n\n`);
            };
            const onNotification = (n: CallNotification) => {
              if (n.call_id !== params.callId) return;
              if (n.kind === "line") queue(sendNewLines);
              if (n.kind === "status") queue(sendStatus);
              // Cost changed: the page re-fetches the call (cost is only returned to platform admins).
              if (n.kind === "cost") send(`event: cost\ndata: {}\n\n`);
              if (n.kind === "score") send(`event: score\ndata: {}\n\n`);
              if (n.kind === "follow_up") send(`event: follow_up\ndata: {}\n\n`);
              if (n.kind === "tool") queue(sendTools);
            };
            const onReconnect = () => queue(sendNewLines);
            const heartbeat = setInterval(() => send(": keep-alive\n\n"), 15_000);

            // Runs once, whichever comes first: the browser leaves (cancel), the request
            // is aborted, or a write fails.
            cleanup = () => {
              if (closed) return;
              closed = true;
              clearInterval(heartbeat);
              listener.off("notification", onNotification);
              listener.off("reconnect", onReconnect);
              try {
                controller.close();
              } catch {
                // already closed or cancelled
              }
            };
            request.signal.addEventListener("abort", () => cleanup());

            send("retry: 2000\n\n");
            queue(sendStatus);
            queue(sendNewLines);
            queue(sendTools);
            listener.on("notification", onNotification);
            listener.on("reconnect", onReconnect);
          },
          cancel() {
            cleanup();
          },
        });

        return new Response(stream, {
          headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            Connection: "keep-alive",
            "X-Accel-Buffering": "no",
          },
        });
      },
    },
  },
});
