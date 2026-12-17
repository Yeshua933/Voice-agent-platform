import { useQuery } from "@tanstack/react-query";
import { createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { DocViewer } from "../../components/docs/doc-viewer";
import { docsMessages as m } from "../../messages/docs";
import { getConsoleDoc, getConsoleDocs } from "../../server/fns";

/** Platform Owner / Admin / Partner Documentation Hub (role-filtered on the server). */
export const Route = createFileRoute("/_app/console/docs")({
  validateSearch: z.object({ doc: z.string().optional().catch(undefined) }),
  beforeLoad: ({ context }) => {
    if (!context.shell.platformPermissions.includes("tenants:read")) throw notFound();
  },
  component: ConsoleDocsPage,
});

function ConsoleDocsPage() {
  const { doc } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const list = useQuery({ queryKey: ["console-docs"], queryFn: () => getConsoleDocs() });
  const docs = list.data ?? [];
  const activeId = doc && docs.some((d) => d.id === doc) ? doc : docs[0]?.id;
  const detail = useQuery({
    queryKey: ["console-doc", activeId],
    queryFn: () => (activeId ? getConsoleDoc({ data: { id: activeId } }) : null),
    enabled: Boolean(activeId),
  });

  return (
    <DocViewer
      title={m.console.title}
      subtitle={m.console.subtitle}
      hint={m.console.syncHint}
      docs={docs}
      activeId={activeId}
      activeDoc={detail.data}
      loading={list.isLoading || detail.isLoading}
      grouped
      onSelect={(id) => void navigate({ search: { doc: id } })}
      testId="console-docs"
    />
  );
}
