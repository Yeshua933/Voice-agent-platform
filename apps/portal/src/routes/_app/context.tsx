import { createFileRoute } from "@tanstack/react-router";
import { layoutMessages as m } from "../../messages/layout";

export const Route = createFileRoute("/_app/context")({
  component: () => <p className="text-muted-foreground">{m.comingSoon("Business context", "I9")}</p>,
});
