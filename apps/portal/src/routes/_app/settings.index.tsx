import { createFileRoute, redirect } from "@tanstack/react-router";
import { canAny } from "../../components/shell/nav";
import { SETTINGS_PAGES } from "./settings";

export const Route = createFileRoute("/_app/settings/")({
  beforeLoad: ({ context }) => {
    const first = SETTINGS_PAGES.find((p) => canAny(context.shell, [p.permission]));
    throw redirect({ to: first?.to ?? "/calls" });
  },
});
