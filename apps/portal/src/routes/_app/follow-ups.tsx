import { createFileRoute } from "@tanstack/react-router";
import { layoutMessages as m } from "../../messages/layout";

export const Route = createFileRoute("/_app/follow-ups")({
  component: () => <p className="text-muted-foreground">{m.comingSoon("Follow-ups", "I13")}</p>,
});
