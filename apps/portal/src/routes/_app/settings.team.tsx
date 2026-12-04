import { notFound, createFileRoute } from "@tanstack/react-router";
import { canAny } from "../../components/shell/nav";
import { layoutMessages as m } from "../../messages/layout";

export const Route = createFileRoute("/_app/settings/team")({
  beforeLoad: ({ context }) => {
    if (!canAny(context.shell, ["team:read"])) throw notFound();
  },
  component: () => <p className="text-muted-foreground">{m.comingSoon("Team", "I14")}</p>,
});
