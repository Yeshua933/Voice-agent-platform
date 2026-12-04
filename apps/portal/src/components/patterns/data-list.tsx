// List page pattern (P5): saved-view tabs, filter chips, a columns menu and a responsive table.
// On a phone each row stacks (primary cells on top, secondary underneath); from md up it is a
// table whose columns the user can hide and reorder (remembered per user in this browser).
import { Link, type LinkProps } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Check, Columns3, Plus, X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "../ui/dropdown-menu";

export interface ColumnDef<Row> {
  id: string;
  label: string;
  cell: (row: Row) => ReactNode;
  /** CSS grid track from md up, e.g. "minmax(0,2fr)" or "7rem". */
  width: string;
  /** Phone layout: "title" (top left), "end" (top right), "sub" (second line), or hidden. */
  phone?: "title" | "end" | "sub";
  /** Cannot be hidden (the column that identifies the row). */
  locked?: boolean;
  align?: "right";
}

export interface ColumnPrefs {
  order: string[];
  hidden: string[];
}

/** Columns in the user's order, without hidden ones. New columns appear at the end. */
export function arrangeColumns<Row>(columns: ColumnDef<Row>[], prefs: ColumnPrefs): ColumnDef<Row>[] {
  const known = prefs.order.filter((id) => columns.some((c) => c.id === id));
  const order = [...known, ...columns.map((c) => c.id).filter((id) => !known.includes(id))];
  return order.map((id) => columns.find((c) => c.id === id)!).filter((c) => c.locked || !prefs.hidden.includes(c.id));
}

export function ColumnsMenu<Row>({ columns, prefs, onChange, label }: { columns: ColumnDef<Row>[]; prefs: ColumnPrefs; onChange: (p: ColumnPrefs) => void; label: { button: string; reset: string; up: string; down: string } }) {
  const ordered = arrangeColumns(columns, { ...prefs, hidden: [] });
  const move = (id: string, by: -1 | 1) => {
    const ids = ordered.map((c) => c.id);
    const i = ids.indexOf(id);
    const j = i + by;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    onChange({ ...prefs, order: ids });
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" size="sm" data-testid="columns-menu">
          <Columns3 />
          <span className="hidden sm:inline">{label.button}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>{label.button}</DropdownMenuLabel>
        {ordered.map((c, i) => {
          const visible = c.locked || !prefs.hidden.includes(c.id);
          return (
            <div key={c.id} className="flex items-center gap-1">
              <DropdownMenuItem
                className="flex-1"
                disabled={c.locked}
                onSelect={(e) => {
                  e.preventDefault();
                  onChange({ ...prefs, hidden: visible ? [...prefs.hidden, c.id] : prefs.hidden.filter((h) => h !== c.id) });
                }}
              >
                <span className={cn("flex size-4 items-center justify-center rounded-sm border border-input", visible && "border-primary bg-primary text-primary-foreground")}>
                  {visible && <Check className="!size-3 !text-primary-foreground" />}
                </span>
                {c.label}
              </DropdownMenuItem>
              <button type="button" className="rounded p-1 text-muted-foreground hover:bg-accent disabled:opacity-30" disabled={i === 0} onClick={() => move(c.id, -1)} aria-label={`${label.up}: ${c.label}`}>
                <ArrowUp className="size-3.5" />
              </button>
              <button type="button" className="rounded p-1 text-muted-foreground hover:bg-accent disabled:opacity-30" disabled={i === ordered.length - 1} onClick={() => move(c.id, 1)} aria-label={`${label.down}: ${c.label}`}>
                <ArrowDown className="size-3.5" />
              </button>
            </div>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => onChange({ order: [], hidden: [] })}>{label.reset}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export interface ViewTab {
  id: string;
  label: string;
  active: boolean;
  onSelect: () => void;
  onRemove?: () => void;
  count?: number;
}

/** Saved views as tabs: the built-in ones, then the user's own, then "Save view". */
export function ViewTabs({ views, onSave, saveLabel, removeLabel }: { views: ViewTab[]; onSave?: () => void; saveLabel: string; removeLabel: string }) {
  return (
    <div className="-mb-px flex items-end gap-4 overflow-x-auto border-b border-border" role="tablist" data-testid="view-tabs">
      {views.map((v) => (
        <span key={v.id} className={cn("group flex shrink-0 items-center gap-1 border-b-2 pb-2 text-sm", v.active ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
          <button type="button" role="tab" aria-selected={v.active} onClick={v.onSelect} className="whitespace-nowrap">
            {v.label}
          </button>
          {v.onRemove && (
            <button type="button" onClick={v.onRemove} className="rounded p-0.5 opacity-60 hover:bg-accent hover:opacity-100" aria-label={`${removeLabel}: ${v.label}`}>
              <X className="size-3" />
            </button>
          )}
        </span>
      ))}
      {onSave && (
        <button type="button" onClick={onSave} className="flex shrink-0 items-center gap-1 whitespace-nowrap pb-2 text-sm text-muted-foreground hover:text-foreground" data-testid="save-view">
          <Plus className="size-3.5" />
          {saveLabel}
        </button>
      )}
    </div>
  );
}

export interface FilterChip {
  id: string;
  label: string;
  onClear: () => void;
}

export function FilterChips({ chips, clearLabel, clearAllLabel, onClearAll }: { chips: FilterChip[]; clearLabel: string; clearAllLabel: string; onClearAll: () => void }) {
  if (chips.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5" data-testid="filter-chips">
      {chips.map((c) => (
        <span key={c.id} className="inline-flex items-center gap-1 rounded-md border border-primary/25 bg-primary-soft py-0.5 pl-2 pr-1 text-xs font-medium text-primary">
          {c.label}
          <button type="button" onClick={c.onClear} className="rounded p-0.5 hover:bg-primary/10" aria-label={`${clearLabel}: ${c.label}`}>
            <X className="size-3" />
          </button>
        </span>
      ))}
      {chips.length > 1 && (
        <button type="button" onClick={onClearAll} className="text-xs text-muted-foreground underline-offset-2 hover:underline">
          {clearAllLabel}
        </button>
      )}
    </div>
  );
}

/** The table itself. Each row is a link to the record. */
export function DataList<Row>({
  columns,
  rows,
  rowKey,
  rowLink,
  empty,
  loading,
  testId,
  rowTestId,
  label,
}: {
  columns: ColumnDef<Row>[];
  rows: Row[] | undefined;
  rowKey: (row: Row) => string;
  rowLink: (row: Row) => LinkProps;
  empty: ReactNode;
  loading: ReactNode;
  testId?: string;
  rowTestId?: string;
  label: string;
}) {
  const template = columns.map((c) => c.width).join(" ");
  const style = { "--cols": template } as React.CSSProperties;
  const phoneClass = (c: ColumnDef<Row>) =>
    c.phone === "title" ? "col-start-1 row-start-1 font-medium" : c.phone === "end" ? "col-start-2 row-start-1 justify-self-end md:justify-self-auto" : c.phone === "sub" ? "col-span-2 text-xs text-muted-foreground md:text-sm md:text-foreground" : "hidden md:block";
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface" role="table" aria-label={label} data-testid={testId}>
      <div className="hidden border-b border-border bg-muted/60 px-3 md:grid md:[grid-template-columns:var(--cols)] md:gap-3" role="row" style={style}>
        {columns.map((c) => (
          <div key={c.id} role="columnheader" className={cn("py-2 text-xs font-medium text-muted-foreground", c.align === "right" && "text-right")}>
            {c.label}
          </div>
        ))}
      </div>
      {rows === undefined && <p className="p-4 text-sm text-muted-foreground">{loading}</p>}
      {rows?.length === 0 && <div className="p-8 text-center text-sm text-muted-foreground">{empty}</div>}
      {rows?.map((row) => (
        <Link
          key={rowKey(row)}
          {...rowLink(row)}
          role="row"
          data-testid={rowTestId}
          style={style}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 border-b border-border px-3 py-2.5 text-sm transition-colors last:border-0 hover:bg-accent/60 md:[grid-template-columns:var(--cols)] md:py-2"
        >
          {columns.map((c) => (
            <div key={c.id} role="cell" className={cn("min-w-0 truncate md:col-auto md:row-auto md:self-center", phoneClass(c), c.align === "right" && "md:text-right")}>
              {c.cell(row)}
            </div>
          ))}
        </Link>
      ))}
    </div>
  );
}
