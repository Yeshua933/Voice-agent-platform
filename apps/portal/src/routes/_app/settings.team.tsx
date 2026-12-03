import { createFileRoute } from "@tanstack/react-router";
import { layoutMessages as m } from "../../messages/layout";

export const Route = createFileRoute("/_app/settings/team")({
  component: () => <p className="text-muted-foreground">{m.comingSoon("Team", "I14")}</p>,
});
