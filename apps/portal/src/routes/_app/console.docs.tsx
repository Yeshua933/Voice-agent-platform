import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect } from "react";
import { z } from "zod";
import { DocCommentsPanel } from "../../components/docs/doc-comments-panel";
import { DocViewer } from "../../components/docs/doc-viewer";
import { VOICE_AGENT_CONSOLE_UI_CONFIG } from "../../config/docs-portal.config";
import { useRegisterScreenContext } from "../../lib/assistant-context";
import { canonicalDocKey } from "../../lib/doc-keys";
import { currentLocale } from "../../lib/i18n";
import { docsMessages as m } from "../../messages/docs";
import { getConsoleDoc, getConsoleDocsBundle } from "../../server/fns";

const DOCS_STALE_MS = 15 * 60_000;
const DOCS_GC_MS = 30 * 60_000;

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
  const queryClient = useQueryClient();
  const initialLanguage = currentLocale().startsWith("es") ? "es" : "en";

  // Single-round-trip bootstrap: fetches the doc list + initial active doc together.
  const bundle = useQuery({
    queryKey: ["console-docs-bundle", initialLanguage],
    queryFn: async () => {
      const res = await getConsoleDocsBundle({ data: { doc, language: initialLanguage } });
      if (res.activeId && res.activeDoc) {
        queryClient.setQueryData(["console-doc", res.activeId], res.activeDoc);
      }
      return res;
    },
    staleTime: DOCS_STALE_MS,
    gcTime: DOCS_GC_MS,
  });

  const docs = bundle.data?.docs ?? [];
  const defaultDocId =
    bundle.data?.activeId ??
    docs.find((d) => d.language === initialLanguage)?.id ??
    docs[0]?.id;
  const activeId = doc && docs.some((d) => d.id === doc) ? doc : defaultDocId;

  // Keep bundle's active doc hydrated in the per-doc cache if present.
  useEffect(() => {
    if (bundle.data?.activeId && bundle.data.activeDoc) {
      queryClient.setQueryData(["console-doc", bundle.data.activeId], (existing: unknown) => existing ?? bundle.data!.activeDoc);
    }
  }, [bundle.data, queryClient]);

  const detail = useQuery({
    queryKey: ["console-doc", activeId],
    queryFn: () => (activeId ? getConsoleDoc({ data: { id: activeId } }) : null),
    enabled: Boolean(activeId),
    staleTime: DOCS_STALE_MS,
    gcTime: DOCS_GC_MS,
    placeholderData: keepPreviousData,
    initialData: () => (activeId && bundle.data?.activeId === activeId ? bundle.data.activeDoc : undefined),
  });

  const prefetchDoc = useCallback(
    (id: string) => {
      void queryClient.prefetchQuery({
        queryKey: ["console-doc", id],
        queryFn: () => getConsoleDoc({ data: { id } }),
        staleTime: DOCS_STALE_MS,
        gcTime: DOCS_GC_MS,
      });
    },
    [queryClient],
  );

  const commentCounts = bundle.data?.commentCounts;
  const activeOpenComments = detail.data && commentCounts ? (commentCounts[canonicalDocKey(detail.data.id)]?.open ?? 0) : 0;

  useRegisterScreenContext(
    {
      layout: "filterable-docs-hub",
      selectedEntity: detail.data ? { kind: "doc", id: detail.data.id, label: detail.data.title } : null,
      summary: {
        totalDocs: docs.length,
        activeLanguage: detail.data?.language ?? initialLanguage,
        activeCategory: detail.data?.category ?? null,
        activeOpenComments,
      },
    },
    [docs.length, detail.data?.id, detail.data?.title, detail.data?.language, detail.data?.category, initialLanguage, activeOpenComments],
  );

  return (
    <DocViewer
      title={m.console.title}
      subtitle={m.console.subtitle}
      hint={m.console.syncHint}
      docs={docs}
      activeId={activeId}
      activeDoc={detail.data}
      loading={bundle.isLoading || (detail.isLoading && !detail.data)}
      fetching={detail.isFetching && detail.isPlaceholderData}
      grouped
      initialLanguage={initialLanguage}
      uiConfig={VOICE_AGENT_CONSOLE_UI_CONFIG}
      commentCounts={commentCounts}
      footer={
        detail.data ? (
          <DocCommentsPanel
            docId={detail.data.id}
            markdown={detail.data.markdown}
            headings={detail.data.headings}
            viewerEmail={bundle.data?.viewer.email}
            viewerRole={bundle.data?.viewer.role}
            onCountsChanged={() => void queryClient.invalidateQueries({ queryKey: ["console-docs-bundle", initialLanguage] })}
          />
        ) : null
      }
      onSelect={(id) => void navigate({ search: { doc: id } })}
      onPrefetch={prefetchDoc}
      testId="console-docs"
    />
  );
}
