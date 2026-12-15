"use client";

import { ArrowUpRight, ChevronRight, FileSearch, MapPinned } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { AgentPanel } from "@/components/directors/AgentPanel";
import { useCompact } from "@/components/shared/useCompact";
import { Page } from "@/components/layout/AppShell";
import { Button, Skeleton } from "@/components/ui";
import type { DirectorConfig } from "@/lib/config";
import { useSession } from "@/lib/store/session";
import { cn } from "@/lib/utils";
import styles from "./Department.module.css";

export type Props = { director: DirectorConfig };

export function TraceButton({ id, label = "View sources" }: { id: string; label?: string }) {
  const open = useSession(s => s.openTrace);
  return <Button aria-label={label} className="max-lg:h-11 max-lg:min-w-11 max-lg:rounded-xl max-lg:border-line max-lg:px-3" onClick={() => open(id)}>
    <FileSearch size={17} /><span className="hidden lg:inline">{label}</span>
    <span className="text-[13px] lg:hidden">{label === "View sources" ? "Sources" : "Source"}</span>
  </Button>;
}

export function Desk({ director, traceId, sub, children }: Props & { traceId?: string; sub: string; children?: ReactNode }) {
  const compact = useCompact("(max-width: 1023px)");
  const [agent, setAgent] = useState<string | null>(null);
  return (
    <Page title={compact ? director.name.split(" and ")[0] : director.name} sub={compact ? undefined : sub} right={traceId && <TraceButton id={traceId} />}>
      <div data-testid={`desk-${director.slug}`} className={cn("space-y-4", styles.desk)}>
        {traceId ? children : <><Skeleton className="h-24" /><Skeleton className="h-96" /></>}
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4 text-xs text-muted max-lg:flex-col max-lg:items-stretch max-lg:gap-0 max-lg:overflow-hidden max-lg:rounded-xl max-lg:border max-lg:bg-panel max-lg:pt-0">
          <h2 className="mr-1 text-[11px] font-semibold tracking-wider uppercase max-lg:bg-panel-2 max-lg:px-4 max-lg:py-3 max-lg:text-xs">Agents</h2>
          {director.agents.map(a => (
            <button key={a.id} type="button" onClick={() => setAgent(a.id)}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-panel px-2.5 py-1.5 font-medium text-ink-2 transition-colors hover:border-accent hover:text-accent max-lg:min-h-12 max-lg:justify-between max-lg:rounded-none max-lg:border-0 max-lg:border-t max-lg:px-4 max-lg:text-[15px]">
              {a.name}<ChevronRight className="size-4 text-muted lg:size-3" />
            </button>
          ))}
          <Link href="/systems" className="ml-auto inline-flex items-center gap-1 font-medium hover:text-accent max-lg:ml-0 max-lg:min-h-12 max-lg:justify-between max-lg:border-t max-lg:border-line max-lg:px-4 max-lg:text-[15px] max-lg:text-accent">System map<ArrowUpRight size={15} /></Link>
        </div>
      </div>
      <AgentPanel agentId={agent} onClose={() => setAgent(null)} />
    </Page>
  );
}

export function Metrics({ items }: { items: [string, ReactNode, string, ("warn" | "bad")?][] }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
      {items.map(([name, value, detail, tone]) => (
        <div key={name} className="min-w-0 bg-panel px-3.5 py-3 lg:px-4 lg:py-3.5">
          <dt className="text-[13px] font-medium text-ink-2 lg:text-xs">{name}</dt>
          <dd className={cn("my-0.5 text-[23px] font-semibold tracking-tight lg:my-1 lg:text-xl xl:text-2xl", tone === "warn" ? "text-warn" : tone === "bad" ? "text-bad" : "text-ink")}>{value}</dd>
          <dd className="text-xs text-muted">{detail}</dd>
        </div>
      ))}
    </dl>
  );
}

export function MapLink({ unit }: { unit: string }) {
  return <Link className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline max-lg:min-h-11 max-lg:text-sm" href={`/fleet?unit=${unit}`}>
    <MapPinned size={15} />Locate unit {unit}<ArrowUpRight size={14} />
  </Link>;
}

export function Range({ label, min, max, step, value, display, onChange }: {
  label: string; min: number; max: number; step: number; value: number; display: string; onChange: (v: number) => void;
}) {
  return (
    <label className="block text-[15px] text-ink-2 lg:text-[13px]">
      <span className="flex justify-between gap-2 lg:mb-1.5">{label}<span className="font-semibold text-ink">{display}</span></span>
      <input aria-label={label} type="range" className="w-full cursor-pointer accent-accent max-lg:block max-lg:h-11" min={min} max={max} step={step}
        value={value} onChange={e => onChange(e.target.valueAsNumber)} />
    </label>
  );
}

export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return <div className="flex items-baseline justify-between gap-3 text-sm lg:text-[13px]"><dt className="text-muted">{label}</dt><dd className="text-right font-medium text-ink">{children}</dd></div>;
}

export function Row({ active, onClick, className, children, detailId }: {
  active: boolean; onClick: () => void; className: string; children: ReactNode; detailId: string;
}) {
  return (
    <button type="button" aria-pressed={active} aria-controls={detailId} onClick={onClick}
      className={cn("grid w-full items-center gap-2 border-l-2 px-3.5 py-3 text-left text-xs transition-colors focus-visible:outline-offset-[-2px]",
        active ? "border-l-accent bg-accent-soft text-ink" : "border-l-transparent text-ink-2 hover:bg-panel-2", className)}>
      {children}
    </button>
  );
}

interface MobileItem {
  id: string;
  name: string;
  value: ReactNode;
  detail: string;
  note?: string;
}

export function MobileRecords({ items, select }: { items: MobileItem[]; select: (id: string) => void }) {
  const [limit, setLimit] = useState(10);
  return (
    <div className="divide-y divide-line border-t border-line">
      {items.slice(0,limit).map(({ id, name, value, detail, note }) => (
        <button key={id} type="button" aria-haspopup="dialog" onClick={() => select(id)}
          className="flex w-full items-center gap-2 px-4 py-3.5 text-left active:bg-panel-2">
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2 text-[15px] font-semibold text-ink">
              {name}<span className="shrink-0 text-sm font-medium">{value}</span>
            </span>
            <span className="mt-1 block text-[13px] text-ink-2">{detail}</span>
            {note && <span className="mt-0.5 block text-xs text-muted">{note}</span>}
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted" />
        </button>
      ))}
      {items.length > limit && (
        <button className="min-h-12 w-full text-sm font-semibold text-accent" onClick={() => setLimit(limit + 10)}>
          Show {Math.min(items.length - limit,10)} more
        </button>
      )}
    </div>
  );
}

export const field = "h-11 min-w-0 rounded-lg border border-line-strong bg-panel px-2.5 text-base text-ink lg:h-8 lg:rounded-md lg:text-xs";
export const filters = "grid grid-cols-2 gap-2 [&_input]:col-span-2 [&_select]:w-full lg:flex lg:flex-wrap lg:[&_select]:w-auto";
export const columns = "grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(290px,1fr)]";
