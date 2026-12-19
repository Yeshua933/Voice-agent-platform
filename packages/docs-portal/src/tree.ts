// Pure tree, Core Spine, breadcrumb, and prev/next navigation helpers for `@vap/docs-portal` (docs-hub structure parity).
import type { DocMeta } from "./types.js";

export type QuickSpineKey = "start" | "active" | "roadmap" | "backlog" | "changelog";

export interface QuickSpineSpec {
  key: QuickSpineKey;
  baseId: string;
}

export interface QuickSpineItem<TCategory extends string = string, TSource extends string = string> {
  key: QuickSpineKey;
  doc: DocMeta<TCategory, TSource>;
}

export const DEFAULT_CORE_SPINE_SPECS: readonly QuickSpineSpec[] = [
  { key: "start", baseId: "project/README" },
  { key: "active", baseId: "project/ACTIVE" },
  { key: "roadmap", baseId: "project/ROADMAP" },
  { key: "backlog", baseId: "project/BACKLOG" },
  { key: "changelog", baseId: "repo/CHANGELOG" },
];

const FOLDER_ACRONYMS: Record<string, string> = {
  ai: "AI",
  api: "API",
  faq: "FAQ",
  i18n: "i18n",
  mx: "MX",
  qa: "QA",
  seo: "SEO",
  sla: "SLA",
  sop: "SOP",
  ui: "UI",
  us: "US",
  ux: "UX",
};

export function formatFolderName(segment: string): string {
  return segment
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) => {
      const lower = word.toLowerCase();
      if (FOLDER_ACRONYMS[lower]) return FOLDER_ACRONYMS[lower]!;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

export interface FolderNode<TCategory extends string = string, TSource extends string = string> {
  name: string;
  path: string;
  indexDoc: DocMeta<TCategory, TSource> | null;
  docs: DocMeta<TCategory, TSource>[];
  children: FolderNode<TCategory, TSource>[];
}

export function buildFolderTree<TCategory extends string = string, TSource extends string = string>(
  items: readonly DocMeta<TCategory, TSource>[],
): FolderNode<TCategory, TSource> {
  interface MutableNode {
    name: string;
    path: string;
    indexDoc: DocMeta<TCategory, TSource> | null;
    docs: DocMeta<TCategory, TSource>[];
    childrenMap: Map<string, MutableNode>;
  }

  const root: MutableNode = { name: "", path: "", indexDoc: null, docs: [], childrenMap: new Map() };

  for (const doc of items) {
    let cursor = root;
    for (const seg of doc.subfolders) {
      let next = cursor.childrenMap.get(seg);
      if (!next) {
        next = {
          name: seg,
          path: cursor.path ? `${cursor.path}/${seg}` : seg,
          indexDoc: null,
          docs: [],
          childrenMap: new Map(),
        };
        cursor.childrenMap.set(seg, next);
      }
      cursor = next;
    }
    if (doc.isFolderIndex && !cursor.indexDoc) {
      cursor.indexDoc = doc;
    } else {
      cursor.docs.push(doc);
    }
  }

  function freeze(node: MutableNode): FolderNode<TCategory, TSource> {
    const children = Array.from(node.childrenMap.values())
      .map(freeze)
      .sort((a, b) => formatFolderName(a.name).localeCompare(formatFolderName(b.name)));
    return {
      name: node.name,
      path: node.path,
      indexDoc: node.indexDoc,
      docs: node.docs,
      children,
    };
  }

  return freeze(root);
}

/** True when a subfolder contains only its own README index and no sibling docs or nested subfolders. */
export function isLeafFolder<TCategory extends string, TSource extends string>(
  node: FolderNode<TCategory, TSource>,
): boolean {
  return Boolean(node.indexDoc) && node.docs.length === 0 && node.children.length === 0;
}

export function countFolderDocs<TCategory extends string, TSource extends string>(
  node: FolderNode<TCategory, TSource>,
): number {
  let total = (node.indexDoc ? 1 : 0) + node.docs.length;
  for (const child of node.children) total += countFolderDocs(child);
  return total;
}

export function folderContainsDoc<TCategory extends string, TSource extends string>(
  node: FolderNode<TCategory, TSource>,
  docId: string | undefined,
): boolean {
  if (!docId) return false;
  if (node.indexDoc?.id === docId) return true;
  if (node.docs.some((d) => d.id === docId)) return true;
  return node.children.some((child) => folderContainsDoc(child, docId));
}

export function pickQuickSpine<TCategory extends string = string, TSource extends string = string>(
  docs: readonly DocMeta<TCategory, TSource>[],
  specs: readonly QuickSpineSpec[] = DEFAULT_CORE_SPINE_SPECS,
): QuickSpineItem<TCategory, TSource>[] {
  const result: QuickSpineItem<TCategory, TSource>[] = [];
  for (const spec of specs) {
    const match = docs.find((d) => d.baseId === spec.baseId);
    if (match) result.push({ key: spec.key, doc: match });
  }
  return result;
}

export interface DocSectionTree<TCategory extends string = string, TSource extends string = string> {
  category: TCategory;
  items: DocMeta<TCategory, TSource>[];
  tree: FolderNode<TCategory, TSource>;
}

export function flattenNavOrder<TCategory extends string = string, TSource extends string = string>(
  quickSpine: readonly QuickSpineItem<TCategory, TSource>[],
  sections: readonly DocSectionTree<TCategory, TSource>[],
): DocMeta<TCategory, TSource>[] {
  const ordered: DocMeta<TCategory, TSource>[] = [];
  const seen = new Set<string>();
  const push = (doc: DocMeta<TCategory, TSource> | null | undefined) => {
    if (!doc || seen.has(doc.id)) return;
    seen.add(doc.id);
    ordered.push(doc);
  };

  for (const item of quickSpine) push(item.doc);

  const walk = (node: FolderNode<TCategory, TSource>) => {
    push(node.indexDoc);
    for (const d of node.docs) push(d);
    for (const child of node.children) walk(child);
  };

  for (const section of sections) {
    walk(section.tree);
  }
  return ordered;
}

export interface DocBreadcrumb {
  label: string;
  docId: string | null;
}

export function buildDocBreadcrumbs<TCategory extends string = string, TSource extends string = string>(
  activeDoc: DocMeta<TCategory, TSource>,
  visibleDocs: readonly DocMeta<TCategory, TSource>[],
  categoryLabel: string,
): DocBreadcrumb[] {
  const crumbs: DocBreadcrumb[] = [];

  const domainIndex = visibleDocs.find(
    (d) => d.category === activeDoc.category && d.subfolders.length === 0 && d.isFolderIndex,
  );
  const isDomainIndexSelf = activeDoc.subfolders.length === 0 && activeDoc.isFolderIndex;
  crumbs.push({
    label: categoryLabel,
    docId: isDomainIndexSelf ? null : domainIndex && domainIndex.id !== activeDoc.id ? domainIndex.id : null,
  });

  for (let i = 0; i < activeDoc.subfolders.length; i++) {
    const prefix = activeDoc.subfolders.slice(0, i + 1);
    const isLastSeg = i === activeDoc.subfolders.length - 1;
    const isSelf = isLastSeg && activeDoc.isFolderIndex;
    const folderIndex = isSelf
      ? null
      : visibleDocs.find(
          (d) =>
            d.category === activeDoc.category &&
            d.isFolderIndex &&
            d.subfolders.length === prefix.length &&
            prefix.every((seg, idx) => d.subfolders[idx] === seg),
        );
    crumbs.push({
      label: formatFolderName(activeDoc.subfolders[i]!),
      docId: folderIndex && folderIndex.id !== activeDoc.id ? folderIndex.id : null,
    });
  }

  if (!activeDoc.isFolderIndex) {
    crumbs.push({ label: activeDoc.title, docId: null });
  }

  return crumbs;
}
