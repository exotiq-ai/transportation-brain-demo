"use client";

import { ArrowUpRight, Bot, ChevronRight, FileSearch, MapPinned } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { AgentPanel } from "@/components/directors/AgentPanel";
import { Page } from "@/components/layout/AppShell";
import { Button, Skeleton } from "@/components/ui";
import type { DirectorConfig } from "@/lib/config";
import { useSession } from "@/lib/store/session";
import { cn } from "@/lib/utils";

export type Props = { director: DirectorConfig };

export function TraceButton({ id, label = "View sources" }: { id: string; label?: string }) {
  const open = useSession(s => s.openTrace);
  return <Button onClick={() => open(id)}><FileSearch size={15} />{label}</Button>;
}

export function Desk({ director, traceId, sub, children }: Props & { traceId?: string; sub: string; children?: ReactNode }) {
  const [agent, setAgent] = useState<string | null>(null);
  return (
    <Page title={director.name} sub={sub} right={traceId && <TraceButton id={traceId} />}>
      <div data-testid={`desk-${director.slug}`} className="space-y-4">
        {traceId ? children : <><Skeleton className="h-24" /><Skeleton className="h-96" /></>}
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4 text-xs text-muted">
          <span className="mr-1 text-[11px] font-semibold tracking-wider uppercase">Agents</span>
          {director.agents.map(a => (
            <button key={a.id} type="button" onClick={() => setAgent(a.id)}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-panel px-2.5 py-1.5 font-medium text-ink-2 transition-colors hover:border-accent hover:text-accent">
              <Bot size={14} />{a.name}<ChevronRight size={12} />
            </button>
          ))}
          <Link href="/systems" className="ml-auto inline-flex items-center gap-1 font-medium hover:text-accent">System map<ArrowUpRight size={13} /></Link>
        </div>
      </div>
      <AgentPanel agentId={agent} onClose={() => setAgent(null)} />
    </Page>
  );
}

export function Metrics({ items }: { items: [string, ReactNode, string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-cols-4">
      {items.map(([name, value, detail]) => (
        <div key={name} className="min-w-0 bg-panel px-4 py-3.5">
          <dt className="text-xs font-medium text-ink-2">{name}</dt>
          <dd className="my-1 text-xl font-semibold tracking-tight text-ink xl:text-2xl">{value}</dd>
          <dd className="text-xs text-muted">{detail}</dd>
        </div>
      ))}
    </dl>
  );
}

export function MapLink({ unit }: { unit: string }) {
  return <Link className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline" href={`/fleet?unit=${unit}`}>
    <MapPinned size={14} />Locate unit {unit}<ArrowUpRight size={13} />
  </Link>;
}

export function Range({ label, min, max, step, value, display, onChange }: {
  label: string; min: number; max: number; step: number; value: number; display: string; onChange: (v: number) => void;
}) {
  return (
    <label className="block text-[13px] text-ink-2">
      <span className="mb-1.5 flex justify-between gap-2">{label}<span className="font-semibold text-ink">{display}</span></span>
      <input aria-label={label} type="range" className="w-full cursor-pointer accent-accent" min={min} max={max} step={step}
        value={value} onChange={e => onChange(e.target.valueAsNumber)} />
    </label>
  );
}

export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return <div className="flex items-baseline justify-between gap-3 text-[13px]"><dt className="text-muted">{label}</dt><dd className="text-right font-medium text-ink">{children}</dd></div>;
}

export function Row({ active, onClick, className, children, detailId }: {
  active: boolean; onClick: () => void; className: string; children: ReactNode; detailId: string;
}) {
  function select() {
    onClick();
    // On narrow devices the detail pane sits below or above the scrollable list.
    if (window.matchMedia("(max-width: 1023px)").matches) {
      requestAnimationFrame(() => document.getElementById(detailId)?.scrollIntoView({
        block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      }));
    }
  }
  return (
    <button type="button" aria-pressed={active} aria-controls={detailId} onClick={select}
      className={cn("grid w-full items-center gap-2 border-l-2 px-3.5 py-3 text-left text-xs transition-colors focus-visible:outline-offset-[-2px]",
        active ? "border-l-accent bg-accent-soft text-ink" : "border-l-transparent text-ink-2 hover:bg-panel-2", className)}>
      {children}
    </button>
  );
}

export const field = "h-8 min-w-0 rounded-md border border-line-strong bg-panel px-2.5 text-xs text-ink";
export const columns = "grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(290px,1fr)]";
