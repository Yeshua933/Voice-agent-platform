// Live React context registry so any screen can publish compact UI layout & state
// directly to the agent-first assistant without DOM scraping.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "@tanstack/react-router";
import type { ScreenContextSnapshot } from "./assistant-types";
import { extractSelectedEntityFromPath, resolveScreenMeta } from "./screen-catalog";
import { visibleConsoleGroups, visibleGroups } from "../components/shell/nav";
import type { Shell } from "../components/shell/types";

export type ScreenContextPatch = Partial<
  Pick<ScreenContextSnapshot, "title" | "layout" | "sections" | "visibleWidgets" | "preset" | "activeFilters" | "selectedEntity" | "summary" | "visibleActions">
>;

interface AssistantScreenRegistryValue {
  patch: ScreenContextPatch | null;
  setPatch: (next: ScreenContextPatch | null) => void;
}

const AssistantScreenRegistry = createContext<AssistantScreenRegistryValue>({
  patch: null,
  setPatch: () => {},
});

export function AssistantScreenProvider({ children }: { children: ReactNode }) {
  const [patch, setPatchState] = useState<ScreenContextPatch | null>(null);
  const { pathname } = useLocation();

  // Clear stale screen-specific patch when navigating to a different route.
  useEffect(() => {
    setPatchState(null);
  }, [pathname]);

  const setPatch = useCallback((next: ScreenContextPatch | null) => {
    setPatchState(next);
  }, []);

  const value = useMemo(() => ({ patch, setPatch }), [patch, setPatch]);
  return <AssistantScreenRegistry.Provider value={value}>{children}</AssistantScreenRegistry.Provider>;
}

/**
 * Call inside any page component to expose its current UI layout, visible widgets,
 * active filters, or KPI summary to the agent-first assistant.
 */
export function useRegisterScreenContext(patch: ScreenContextPatch | null, deps: readonly unknown[]) {
  const { setPatch } = useContext(AssistantScreenRegistry);
  useEffect(() => {
    if (!patch) return;
    setPatch(patch);
    return () => setPatch(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/** Build the complete, bounded ScreenContextSnapshot for the active route + live UI state. */
export function useAssistantScreenSnapshot(shell: Shell, locale: "en-US" | "es-MX"): ScreenContextSnapshot {
  const { pathname, searchStr } = useLocation();
  const { patch } = useContext(AssistantScreenRegistry);

  return useMemo(() => {
    const meta = resolveScreenMeta(pathname);
    const inConsole = pathname.startsWith("/console");
    const routes = (inConsole ? visibleConsoleGroups(shell) : visibleGroups(shell))
      .flatMap((g) => g.items.map((i) => i.to));

    const queryFilters: Record<string, string> = {};
    if (searchStr) {
      const sp = new URLSearchParams(searchStr.startsWith("?") ? searchStr.slice(1) : searchStr);
      for (const [k, v] of sp.entries()) {
        if (k && v && Object.keys(queryFilters).length < 6) queryFilters[k.slice(0, 32)] = v.slice(0, 80);
      }
    }

    const baseFilters = Object.keys(queryFilters).length ? queryFilters : undefined;
    const selectedEntity = patch?.selectedEntity !== undefined ? patch.selectedEntity : extractSelectedEntityFromPath(pathname);

    return {
      pathname,
      surface: meta.surface,
      screenId: meta.screenId,
      title: patch?.title ?? (locale === "es-MX" ? meta.title.es : meta.title.en),
      layout: patch?.layout ?? meta.layout,
      sections: patch?.sections ?? [...meta.sections],
      visibleWidgets: patch?.visibleWidgets,
      preset: patch?.preset,
      activeFilters: patch?.activeFilters ?? baseFilters,
      selectedEntity,
      summary: patch?.summary,
      visibleActions: patch?.visibleActions ?? [...meta.capabilities],
      availableRoutes: routes,
    };
  }, [pathname, searchStr, patch, shell, locale]);
}
