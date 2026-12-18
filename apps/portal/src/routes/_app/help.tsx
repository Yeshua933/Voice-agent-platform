import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect } from "react";
import { z } from "zod";
import { DocViewer } from "../../components/docs/doc-viewer";
import { VOICE_AGENT_HELP_UI_CONFIG } from "../../config/docs-portal.config";
import { canAny } from "../../components/shell/nav";
import { docsMessages as m } from "../../messages/docs";
import { getHelpDoc, getHelpDocsBundle } from "../../server/fns";

const DOCS_STALE_MS = 15 * 60_000;
const DOCS_GC_MS = 30 * 60_000;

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
  const queryClient = useQueryClient();

  const bundle = useQuery({
    queryKey: ["help-docs-bundle"],
    queryFn: async () => {
      const res = await getHelpDocsBundle({ data: { doc } });
      if (res.activeId && res.activeDoc) {
        queryClient.setQueryData(["help-doc", res.activeId], res.activeDoc);
      }
      return res;
    },
    staleTime: DOCS_STALE_MS,
    gcTime: DOCS_GC_MS,
  });

  const docs = bundle.data?.docs ?? [];
  const activeId = doc && docs.some((d) => d.id === doc) ? doc : (bundle.data?.activeId ?? docs[0]?.id);

  useEffect(() => {
    if (bundle.data?.activeId && bundle.data.activeDoc) {
      queryClient.setQueryData(["help-doc", bundle.data.activeId], (existing: unknown) => existing ?? bundle.data!.activeDoc);
    }
  }, [bundle.data, queryClient]);

  const detail = useQuery({
    queryKey: ["help-doc", activeId],
    queryFn: () => (activeId ? getHelpDoc({ data: { id: activeId } }) : null),
    enabled: Boolean(activeId),
    staleTime: DOCS_STALE_MS,
    gcTime: DOCS_GC_MS,
    placeholderData: keepPreviousData,
    initialData: () => (activeId && bundle.data?.activeId === activeId ? bundle.data.activeDoc : undefined),
  });

  const prefetchDoc = useCallback(
    (id: string) => {
      void queryClient.prefetchQuery({
        queryKey: ["help-doc", id],
        queryFn: () => getHelpDoc({ data: { id } }),
        staleTime: DOCS_STALE_MS,
        gcTime: DOCS_GC_MS,
      });
    },
    [queryClient],
  );

  return (
    <DocViewer
      title={m.help.title}
      subtitle={m.help.subtitle}
      docs={docs}
      activeId={activeId}
      activeDoc={detail.data}
      loading={bundle.isLoading || (detail.isLoading && !detail.data)}
      fetching={detail.isFetching && detail.isPlaceholderData}
      uiConfig={VOICE_AGENT_HELP_UI_CONFIG}
      onSelect={(id) => void navigate({ search: { doc: id } })}
      onPrefetch={prefetchDoc}
      testId="customer-help"
    />
  );
}
