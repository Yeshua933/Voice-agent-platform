// Ctrl+K (Cmd+K on a Mac) search: jump to a page, or find a call by topic or the caller's last
// four digits. Calls come from the same server function as the inbox, so permissions match.
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Phone } from "lucide-react";
import { useEffect, useState } from "react";
import { layoutMessages as m } from "../../messages/layout";
import { getCalls } from "../../server/fns";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "../ui/command";
import { Dialog, DialogContent, DialogTitle } from "../ui/dialog";
import { visibleConsoleGroups, visibleGroups } from "./nav";
import type { Shell } from "./types";

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function useCommandShortcut(setOpen: (fn: (open: boolean) => boolean) => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setOpen]);
}

export function CommandMenu({ shell, open, onOpenChange }: { shell: Shell; open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const q = useDebounced(query.trim(), 200);
  const canSearchCalls = Boolean(shell.active) && q.length >= 2;
  const calls = useQuery({
    queryKey: ["command-calls", shell.active?.tenantId, q],
    queryFn: () => getCalls({ data: { view: "all", q } }),
    enabled: open && canSearchCalls,
    staleTime: 5_000,
  });
  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  const pages = [...visibleGroups(shell), ...visibleConsoleGroups(shell)]
    .flatMap((g) => g.items)
    .filter((p, i, all) => all.findIndex((x) => x.to === p.to) === i)
    .filter((p) => p.label.toLowerCase().includes(query.trim().toLowerCase()));
  const go = (to: string) => {
    onOpenChange(false);
    void navigate({ to });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[20%] max-w-xl translate-y-0 gap-0 overflow-hidden p-0" aria-describedby={undefined} hideClose>
        <DialogTitle className="sr-only">{m.search.dialog}</DialogTitle>
        <Command shouldFilter={false} data-testid="command-menu">
          <CommandInput value={query} onValueChange={setQuery} placeholder={m.search.placeholder} />
          <CommandList>
            {pages.length > 0 && (
              <CommandGroup heading={m.search.pages}>
                {pages.map((p) => (
                  <CommandItem key={p.to} value={`page:${p.to}`} onSelect={() => go(p.to)}>
                    <p.icon aria-hidden />
                    {p.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {canSearchCalls && (calls.data?.length ?? 0) > 0 && (
              <CommandGroup heading={m.search.calls}>
                {calls.data!.slice(0, 8).map((c) => (
                  <CommandItem key={c.id} value={`call:${c.id}`} onSelect={() => go(`/calls/${c.id}`)}>
                    <Phone aria-hidden />
                    <span className="font-medium tabular-nums">{c.callerMasked}</span>
                    <span className="truncate text-muted-foreground">{c.topic ?? ""}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {canSearchCalls && calls.isFetching && !calls.data && <p className="px-3 py-2 text-sm text-muted-foreground">{m.search.searching}</p>}
            <CommandEmpty>{m.search.empty}</CommandEmpty>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
