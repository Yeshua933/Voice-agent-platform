import { createFileRoute, redirect } from "@tanstack/react-router";
import { SETTINGS_PAGES, pageAllowed } from "./settings";

export const Route = createFileRoute("/_app/settings/")({
  beforeLoad: ({ context }) => {
    const first = SETTINGS_PAGES.find((p) => pageAllowed(context.shell, p));
    throw redirect({ to: first?.to ?? "/calls" });
  },
});
