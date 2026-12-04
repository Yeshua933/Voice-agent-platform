import type { getShell } from "../../server/fns";

export type Shell = NonNullable<Awaited<ReturnType<typeof getShell>>>;
