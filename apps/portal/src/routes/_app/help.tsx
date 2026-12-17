import { useQuery } from "@tanstack/react-query";
import { createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { DocViewer } from "../../components/docs/doc-viewer";
import { canAny } from "../../components/shell/nav";
import { docsMessages as m } from "../../messages/docs";
import { getHelpDoc, getHelpDocs } from "../../server/fns";

/** Customer-facing Help Center: reads only customer-safe guides from `docs/help/`. */
export const Route = createFileRoute("/_app/help")({
  validateSearch: z.object({ doc: z.string().optional().catch(undefined) }),
  beforeLoad: ({ context }) => {
    if (!canAny(context.shell, ["calls:read"])) throw notFound();
  },
  component: HelpPage,
});

function HelpPage() {
  const { doc } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const list = useQuery({ queryKey: ["help-docs"], queryFn: () => getHelpDocs() });
  const docs = list.data ?? [];
  const activeId = doc && docs.some((d) => d.id === doc) ? doc : docs[0]?.id;
  const detail = useQuery({
    queryKey: ["help-doc", activeId],
    queryFn: () => (activeId ? getHelpDoc({ data: { id: activeId } }) : null),
    enabled: Boolean(activeId),
  });

  return (
    <DocViewer
      title={m.help.title}
      subtitle={m.help.subtitle}
      docs={docs}
      activeId={activeId}
      activeDoc={detail.data}
      loading={list.isLoading || detail.isLoading}
      onSelect={(id) => void navigate({ search: { doc: id } })}
      testId="customer-help"
    />
  );
}
