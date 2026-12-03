import { createFileRoute } from "@tanstack/react-router";
import { inboxMessages as m } from "../../messages/inbox";

export const Route = createFileRoute("/_app/calls/")({
  // On a phone the list fills the screen; on wider screens this sits in the middle pane.
  component: () => <p className="hidden pt-8 text-center text-muted-foreground md:block">{m.selectCall}</p>,
});
