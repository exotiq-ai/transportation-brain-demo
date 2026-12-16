"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, Copy, Keyboard } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";
import { Sheet } from "@/components/ui";
import { useCompact } from "@/components/shared/useCompact";
import { formatTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { QuickActions, Risk } from "./ApprovalCard";
import { bounds, cell, clipboardText, columns, type Column, type Point, type Range, type Request, type Sort } from "./model";
import styles from "./Approvals.module.css";

type Props = {
  rows: Request[];
  total: number;
  sort: Sort;
  onSort: (key: Column) => void;
  review: (row: Request) => void;
  highlight?: string;
};

const pos = (p: Point) => `${String.fromCharCode(65 + p.col)}${p.row + 1}`;
const single = (p: Point) => ({ anchor: p, end: p });

function Value({ row, field, open, phone }: { row: Request; field: Column; open: () => void; phone: boolean }) {
  switch (field) {
    case "request":
      return (
        <>
          <button
            data-testid={`review-${row.a.id}`} tabIndex={-1} aria-haspopup="dialog" type="button"
            className="block max-w-full truncate text-left font-semibold text-ink hover:text-accent hover:underline"
            onClick={open}
          >{row.title}</button>
          {phone && <span className="mt-1 flex items-center gap-1.5 text-[11px] text-muted"><Risk a={row.a} /> · {row.a.id}</span>}
          {(!phone || row.scenario) && (
            <span className={styles.secondary}>
              {row.scenario && <span className="font-medium text-sim">{row.scenario.label}</span>}
              {!phone && <>{row.scenario && " · "}{row.detail}</>}
            </span>
          )}
        </>
      );
    case "impact":
      return <><span className="block truncate font-medium text-ink">{row.impact}</span><span className={styles.secondary}>{row.context}</span></>;
    case "department":
      return <><span className="block truncate">{row.department}</span><span className={styles.secondary}>{row.source}</span></>;
    case "risk": return <Risk a={row.a} />;
    case "time":
      return <><span>{formatTime(row.a.createdAt)}</span><span className={styles.secondary}>{row.a.id}</span></>;
  }
}

function ShortcutGuide({ close }: { close: () => void }) {
  return (
    <Sheet open onOpenChange={v => { if (!v) close(); }} title="Spreadsheet shortcuts" width="max-w-md">
      <dl className="divide-y divide-line px-5">
        {[
          ["Move between cells", "Arrow keys"],
          ["Extend a selection", "Shift + arrows"],
          ["First or last column", "Home / End"],
          ["Review request", "Enter"],
          ["Select a row", "Space"],
          ["Select all visible rows", "Ctrl / ⌘ + A"],
          ["Copy to a spreadsheet", "Ctrl / ⌘ + C"],
          ["Clear selection", "Esc"],
        ].map(([task, keys]) => (
          <div className="flex items-center justify-between gap-2 py-3" key={task}>
            <dt className="text-sm">{task}</dt><dd className="rounded-md border border-line bg-panel-2 px-2 py-1 text-xs">{keys}</dd>
          </div>
        ))}
      </dl>
      <p className="p-5 text-[13px] leading-relaxed text-muted">Drag through cells to select a range. Select whole rows to copy complete request summaries with column headings. Decisions apply to one request at a time.</p>
    </Sheet>
  );
}

export function ApprovalGrid(props: Props) {
  const phone = useCompact();
  const [field, setField] = useState<Column>("impact");
  return (
    <Grid key={phone ? field : "all"} {...props} phone={phone} field={field} changeField={setField} />
  );
}

function Grid({ rows, total, sort, onSort, review, highlight, phone, field, changeField }: Props & {
  phone: boolean; field: Column; changeField: (field: Column) => void;
}) {
  const fields = phone ? columns.filter(c => c.key === "request" || c.key === field) : columns;
  const first = Math.max(0, rows.findIndex(r => r.a.id === highlight));
  const [range, setRange] = useState<Range | null>(() => highlight ? single({ row: first, col: 0 }) : null);
  const [checked, setChecked] = useState<number[]>([]);
  const [guide, setGuide] = useState(false);
  const [manualCopy, setManualCopy] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const lastRow = useRef<number | null>(null);
  const active = range?.end ?? { row: first, col: 0 };
  const box = range && bounds(range);
  const multi = box && (box.top !== box.bottom || box.left !== box.right);
  const all = checked.length === rows.length;
  const ids = rows.map((_, i) => i);
  const reset = () => { setChecked([]); setRange(null); lastRow.current = null; };
  const selectAll = (enabled: boolean) => {
    reset();
    if (enabled) setChecked(ids);
  };
  const selectRow = (index: number, shift: boolean) => {
    const anchor = shift ? lastRow.current ?? index : index;
    const next = new Set(checked);
    const remove = next.has(index);
    for (let i = Math.min(anchor, index); i <= Math.max(anchor, index); i++) {
      if (remove) next.delete(i);
      else next.add(i);
    }
    setRange(null);
    setChecked([...next]);
    lastRow.current = index;
  };
  const choose = (point: Point, extend = false, focus = false) => {
    setRange({ anchor: extend ? range?.anchor ?? active : point, end: point });
    setChecked([]);
    lastRow.current = null;
    if (focus) {
      const el = root.current?.querySelector<HTMLElement>(`[data-cell="${pos(point)}"]`);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  };
  const asText = () => clipboardText(checked.length ? rows.filter((_, i) => checked.includes(i)) : rows, range ?? undefined, fields.map(c => c.key));
  const copy = async () => {
    const content = asText();
    try {
      await navigator.clipboard.writeText(content);
      toast.success("Copied to clipboard");
    } catch {
      // File previews and webviews can deny clipboard access.
      setManualCopy(content);
    }
  };
  const keyboard = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") { reset(); return; }
    const command = event.ctrlKey || event.metaKey;
    if (command && ["a", "c"].includes(event.key.toLowerCase())) {
      event.preventDefault();
      if (event.key.toLowerCase() === "a") selectAll(true);
      else void copy();
      return;
    }
    const field = (event.target as HTMLElement).closest<HTMLElement>("[data-cell]");
    if (!field || event.target !== field) return;
    const point = { row: Number(field.dataset.row), col: Number(field.dataset.col) };
    const lastCol = fields.length - 1;
    const last = rows.length - 1;
    switch (event.key) {
      case "ArrowRight": point.col = command ? lastCol : Math.min(lastCol, point.col + 1); break;
      case "ArrowLeft": point.col = command ? 0 : Math.max(0, point.col - 1); break;
      case "ArrowDown": point.row = command ? last : Math.min(last, point.row + 1); break;
      case "ArrowUp": point.row = command ? 0 : Math.max(0, point.row - 1); break;
      case "Home": point.col = 0; if (command) point.row = 0; break;
      case "End": point.col = lastCol; if (command) point.row = last; break;
      case "Enter": event.preventDefault(); review(rows[point.row]); return;
      case " ": event.preventDefault(); selectRow(point.row, event.shiftKey); return;
      default: return;
    }
    event.preventDefault();
    choose(point, event.shiftKey, true);
  };
  const label = checked.length ? `${checked.length} selected`
    : range ? multi ? `${pos(range.anchor)}:${pos(range.end)}` : pos(active)
    : `${rows.length}${rows.length !== total ? " of " + total : ""} requests`;
  const copyLabel = checked.length ? "Copy rows" : range ? multi ? "Copy range" : "Copy cell" : "Copy table";

  return (
    <div className={styles.sheet}>
      <div ref={root} role="grid" aria-label="Pending approvals" aria-multiselectable className={styles.viewport} onKeyDown={keyboard}>
        <div className={styles.head} role="row">
          <div role="columnheader" className={styles.select}>
            <input type="checkbox" checked={all} aria-label="Select all visible requests" onChange={() => selectAll(!all)}
              ref={el => { if (el) el.indeterminate = !!checked.length && !all; }} />
          </div>
          {fields.map((c, index) => {
            const current = c.key === sort.key;
            const Icon = !current ? ArrowUpDown : sort.desc ? ArrowDown : ArrowUp;
            return (
              <div key={c.key} role="columnheader" aria-sort={!current ? "none" : sort.desc ? "descending" : "ascending"}>
                <button className={styles.column} onClick={() => onSort(c.key)} aria-label={`Sort by ${c.name.toLowerCase()}`}>
                  <span aria-hidden className={styles.letter}>{String.fromCharCode(65 + index)}</span>
                  <span>{c.name}</span>
                  <Icon aria-hidden size={13} className={cn("ml-auto shrink-0 text-muted", current && "text-accent")} />
                </button>
              </div>
            );
          })}
          {!phone && <div role="columnheader" className="flex items-center justify-center">Decision</div>}
        </div>
        <ul role="rowgroup" data-testid="approvals-pending">
          {rows.map((r, i) => (
            <li key={r.a.id} role="row" id={r.a.id} data-testid={`approval-${r.a.id}`} data-status={r.a.status}
              className={styles.line} aria-selected={checked.includes(i)}>
              <div className={styles.select} role="rowheader">
                <input type="checkbox" aria-label={`Select ${r.a.id}`} checked={checked.includes(i)}
                  onChange={event => selectRow(i, (event.nativeEvent as MouseEvent).shiftKey)} />
                <span aria-hidden>{i + 1}</span>
              </div>
              {fields.map((column, j) => {
                const point = { row: i, col: j };
                const current = i === active.row && j === active.col;
                const selected = box && i >= box.top && i <= box.bottom && j >= box.left && j <= box.right;
                return (
                  <div key={column.key} role="gridcell" tabIndex={current ? 0 : -1}
                    className={styles.cell} data-cell={pos(point)} data-row={i} data-col={j}
                    data-active={current && !!range} aria-selected={!!selected || checked.includes(i)}
                    title={[cell(r, column.key), { request: r.detail, impact: r.context, department: r.owner, risk: "", time: r.a.id }[column.key]].filter(Boolean).join(" · ")}
                    onFocus={e => {
                      if (!range && !checked.length && e.target === e.currentTarget) setRange(single(point));
                    }}
                    onMouseDown={e => {
                      if (phone || e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
                      e.preventDefault();
                      choose(point, e.shiftKey, true);
                    }}
                    onMouseEnter={e => { if (e.buttons === 1 && range) choose(point, true, true); }}
                    onClick={e => { if (phone && !(e.target as HTMLElement).closest("button")) review(r); }}
                    onDoubleClick={() => review(r)}>
                    <Value row={r} field={column.key} open={() => review(r)} phone={phone} />
                  </div>
                );
              })}
              {!phone && <div role="gridcell" className="flex items-center justify-center gap-1">
                <div className="hidden lg:block"><QuickActions row={r} open={() => review(r)} /></div>
                <button type="button" className="grid size-11 place-items-center text-accent lg:hidden"
                  aria-label={`Review ${r.a.id}`} onClick={() => review(r)}><ChevronRight size={16} /></button>
              </div>}
            </li>
          ))}
        </ul>
      </div>
      <div className={styles.status}>
        <span aria-live="polite" className="shrink-0 font-medium text-ink-2">{label}</span>
        {range || checked.length ? (
          <button type="button" className="shrink-0 text-accent hover:underline" onClick={reset}>Clear</button>
        ) : <span className="hidden md:inline">Select cells to copy · Enter to review</span>}
        {range && <span className="hidden min-w-0 truncate md:block">{cell(rows[active.row], fields[active.col].key)}</span>}
        {phone && !range && !checked.length && (
          <select className="min-h-11 min-w-0 max-w-28 text-xs font-medium text-accent"
            aria-label="Second column" value={field} onChange={e => changeField(e.target.value as Column)}>
            {columns.slice(1).map(c => <option key={c.key} value={c.key}>{c.name}</option>)}
          </select>
        )}
        <button type="button" aria-label="Keyboard shortcuts" className="ml-auto hidden shrink-0 items-center gap-1 hover:text-accent md:flex"
          onClick={() => setGuide(true)} title="Keyboard shortcuts"><Keyboard size={16} /></button>
        <button type="button" className="inline-flex shrink-0 items-center gap-1.5 font-medium text-ink-2 hover:text-accent max-md:ml-auto"
          onClick={copy}><Copy size={14} />{copyLabel}</button>
      </div>
      {guide && <ShortcutGuide close={() => setGuide(false)} />}
      {manualCopy && (
        <Sheet open onOpenChange={v => { if (!v) setManualCopy(""); }} title="Copy to spreadsheet"
          description="Automatic copying is unavailable. Select the text and use your device’s Copy command.">
          <textarea className="m-4 h-60 w-[calc(100%-2rem)] rounded-xl border border-line p-3 font-mono text-xs"
            aria-label="Spreadsheet values" readOnly value={manualCopy} onFocus={e => e.currentTarget.select()} />
        </Sheet>
      )}
    </div>
  );
}
