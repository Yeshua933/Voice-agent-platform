import { createFileRoute } from "@tanstack/react-router";

/** Catches /admin/<anything> so the parent route can redirect it to the console. */
export const Route = createFileRoute("/_app/admin/$")({});
