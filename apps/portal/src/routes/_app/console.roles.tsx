import { createFileRoute } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { Fragment } from "react";
import {
  BUSINESS_PERMISSIONS,
  BUSINESS_ROLES,
  BUSINESS_ROLE_PERMISSIONS,
  PLATFORM_PERMISSIONS,
  PLATFORM_ROLES,
  PLATFORM_ROLE_PERMISSIONS,
  ROLE_LABELS,
} from "../../lib/access";
import { accessMessages } from "../../messages/console";

/** Roles × permissions (P9), generated from lib/access.ts so it can't drift from what the server enforces. */
export const Route = createFileRoute("/_app/console/roles")({
  component: Roles,
});

function Matrix<R extends string, P extends string>({ title, roles, permissions, grants }: { title: string; roles: readonly R[]; permissions: Record<P, string>; grants: Record<R, readonly P[]> }) {
  const r = accessMessages.roles;
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-surface">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{title}</caption>
        <thead className="bg-muted/60">
          <tr>
            <th className="sticky left-0 bg-muted px-3 py-2 text-left text-xs font-medium text-muted-foreground">{r.permission}</th>
            {roles.map((role) => (
              <th key={role} className="px-3 py-2 text-center text-xs font-medium text-muted-foreground">
                {ROLE_LABELS[role as keyof typeof ROLE_LABELS]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(Object.entries(permissions) as Array<[P, string]>).map(([key, label]) => (
            <tr key={key} className="border-t border-border">
              <th scope="row" className="sticky left-0 bg-surface px-3 py-2 text-left font-normal">
                <span className="block">{label}</span>
                <code className="text-xs text-muted-foreground">{key}</code>
              </th>
              {roles.map((role) => {
                const has = grants[role].includes(key);
                return (
                  <td key={role} className="px-3 py-2 text-center">
                    {has ? <Check className="mx-auto size-4 text-ok" aria-label="yes" /> : <span className="text-muted-foreground" aria-label="no">·</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Roles() {
  const r = accessMessages.roles;
  return (
    <section className="space-y-6" data-testid="roles-matrix">
      <div>
        <h1 className="text-xl font-semibold">{r.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{r.intro}</p>
      </div>
      {[
        { title: r.business, node: <Matrix title={r.business} roles={BUSINESS_ROLES} permissions={BUSINESS_PERMISSIONS} grants={BUSINESS_ROLE_PERMISSIONS} /> },
        { title: r.platform, node: <Matrix title={r.platform} roles={PLATFORM_ROLES} permissions={PLATFORM_PERMISSIONS} grants={PLATFORM_ROLE_PERMISSIONS} /> },
      ].map((s) => (
        <Fragment key={s.title}>
          <h2 className="text-base font-semibold">{s.title}</h2>
          {s.node}
        </Fragment>
      ))}
    </section>
  );
}
