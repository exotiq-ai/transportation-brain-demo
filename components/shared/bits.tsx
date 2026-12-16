"use client";
import {
  AlertTriangle, Banknote, CheckCircle2, CircleAlert, CircleDot, Database, FileCheck2, FlaskConical, Fuel, Globe2, HelpCircle,
  Info, Landmark, Lock, MapPinned, PlugZap, Route, Ticket, TrendingUp, Truck, Wrench, XCircle, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { SystemMark } from "@/components/systems/SystemMark";
import { systemById, type BadgeKind } from "@/lib/config";
import type { KpiStatus } from "@/lib/kpi";
import type { AnswerLink, AnswerTable, DeniedInfo, Severity } from "@/lib/types";
import { cn } from "@/lib/utils";

// Neutral category symbols remain available for non-vendor contexts.
const CATEGORY_ICON: Record<string, LucideIcon> = {
  Telematics: MapPinned, TMS: Truck, Maintenance: Wrench, "Routing and mileage": Route, "Fuel optimization": Fuel, Operations: HelpCircle,
  "Public data": Globe2, "Freight market rates": TrendingUp, "Fuel cards": Banknote, "Tolls and bypass": Ticket,
  "Accounting and payroll (Mexico)": Landmark, "Customs eManifest": FileCheck2, Database: Database, Requested: PlugZap,
};
export const categoryIcon = (category: string): LucideIcon => CATEGORY_ICON[category] ?? CircleDot;

export function SystemChip({ id, className }: { id: string; className?: string }) {
  const s = systemById(id);
  return (
    <span title={s ? `${s.name}: ${s.category}` : id} className={cn("inline-flex items-center gap-1 rounded-md border border-line bg-panel-2 px-1.5 py-0.5 text-[11px] font-medium text-ink-2", className)}>
      <SystemMark id={id} size={13} />
      {s?.name ?? id}
    </span>
  );
}

export function SimTag({ className }: { className?: string }) {
  return (
    <span data-testid="sim-tag" className={cn("inline-flex items-center gap-1 rounded border border-sim/30 bg-sim-soft px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-sim", className)}>
      <FlaskConical aria-hidden className="h-3 w-3" />SIMULATED
    </span>
  );
}

const STATUS: Record<KpiStatus, { label: string; cls: string; Icon: LucideIcon }> = {
  on_target: { label: "On target", cls: "bg-good-soft text-good", Icon: CheckCircle2 },
  watch: { label: "Watch", cls: "bg-warn-soft text-warn", Icon: AlertTriangle },
  off_target: { label: "Off target", cls: "bg-bad-soft text-bad", Icon: XCircle },
};
export function StatusBadge({ status, label, className }: { status: KpiStatus; label?: string; className?: string }) {
  const s = STATUS[status];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold", s.cls, className)}>
      <s.Icon aria-hidden className="h-3 w-3" />{label ?? s.label}
    </span>
  );
}
export const statusColorVar = (s: KpiStatus) => (s === "on_target" ? "var(--good)" : s === "watch" ? "var(--warn)" : "var(--bad)");

const SEV: Record<Severity, { label: string; cls: string; Icon: LucideIcon }> = {
  high: { label: "High", cls: "bg-bad-soft text-bad", Icon: CircleAlert },
  medium: { label: "Medium", cls: "bg-warn-soft text-warn", Icon: AlertTriangle },
  low: { label: "Low", cls: "bg-panel-2 text-ink-2 border border-line", Icon: Info },
};
export function SeverityBadge({ severity, suffix }: { severity: Severity; suffix?: string }) {
  const s = SEV[severity];
  return (
    <span className={cn("inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold", s.cls)}>
      <s.Icon aria-hidden className="h-3 w-3" />{s.label}{suffix ? ` ${suffix}` : ""}
    </span>
  );
}

const BADGE: Record<BadgeKind, string> = {
  Connected: "bg-good-soft text-good", "Via McLeod": "bg-accent-soft text-accent", "Upgrade in January": "bg-warn-soft text-warn",
  "Write-restricted": "bg-bad-soft text-bad", Sensitive: "bg-sim-soft text-sim", Requested: "bg-panel-2 text-muted border border-dashed border-line-strong",
  Proposed: "bg-accent text-accent-ink",
};
export function ConnBadge({ kind }: { kind: BadgeKind }) {
  return <span className={cn("inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap", BADGE[kind])}>{kind === "Sensitive" || kind === "Write-restricted" ? <Lock aria-hidden className="h-2.5 w-2.5" /> : null}{kind}</span>;
}

/** Tiny formatter: **bold**, and lines starting with "- " become a list. */
function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith("**") ? <strong key={i} className="font-semibold text-ink">{part.slice(2, -2)}</strong> : <span key={i}>{part}</span>));
}
export function RichText({ text, className }: { text: string; className?: string }) {
  const blocks: React.ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length) blocks.push(<ul key={`u${blocks.length}`} className="ml-4 list-disc space-y-1">{bullets.map((b, i) => <li key={i}>{inline(b)}</li>)}</ul>);
    bullets = [];
  };
  for (const line of text.split("\n")) {
    if (line.startsWith("- ")) bullets.push(line.slice(2));
    else if (line.trim()) { flush(); blocks.push(<p key={`p${blocks.length}`}>{inline(line)}</p>); }
  }
  flush();
  return <div className={cn("space-y-2 text-sm leading-relaxed text-ink-2", className)}>{blocks}</div>;
}

export function AnswerTableView({ table }: { table: AnswerTable }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <ul className="divide-y divide-line md:hidden">
        {table.rows.map((r, i) => (
          <li key={i} className="px-3 py-2.5">
            <h4 className="font-semibold text-sm text-ink"><span className="sr-only">{table.columns[0]} </span>{r[0]}</h4>
            <dl className="mt-1 grid gap-1">
              {r.slice(1).map((value,j) => <div key={j} className="flex justify-between gap-3 text-[13px]"><dt className="text-muted">{table.columns[j+1]}</dt><dd className="text-right font-medium wrap-anywhere">{value}</dd></div>)}
            </dl>
          </li>
        ))}
      </ul>
      <table className="hidden md:table w-full text-xs">
        <thead className="bg-panel-2 text-muted">
          <tr>{table.columns.map((c, i) => <th key={c} className={cn("px-2.5 py-1.5 font-medium whitespace-nowrap", table.align?.[i] === "right" ? "text-right" : "text-left")}>{c}</th>)}</tr>
        </thead>
        <tbody>
          {table.rows.map((r, i) => (
            <tr key={i} className="border-t border-line">
              {r.map((c, j) => <td key={j} className={cn("px-2.5 py-1.5 whitespace-nowrap", table.align?.[j] === "right" ? "text-right" : "text-left", j === 0 && "font-medium text-ink")}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DeniedCard({ denied }: { denied: DeniedInfo }) {
  return (
    <div data-testid="denied-card" className="rounded-lg border border-line-strong bg-panel-2 p-3 text-sm">
      <div className="flex items-center gap-2 font-semibold text-ink"><Lock aria-hidden className="h-4 w-4 text-muted" />Not available for your role</div>
      <dl className="mt-2 space-y-1.5 text-ink-2">
        <div><dt className="inline font-medium text-ink">What was asked: </dt><dd className="inline">{denied.asked}</dd></div>
        <div><dt className="inline font-medium text-ink">Why not: </dt><dd className="inline">{denied.reason}</dd></div>
        <div><dt className="inline font-medium text-ink">Who can approve access: </dt><dd className="inline">{denied.whoCanApprove}</dd></div>
      </dl>
    </div>
  );
}

export function LinksRow({ links, onNavigate }: { links: AnswerLink[]; onNavigate?: () => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {links.map((l) => <Link key={l.href + l.label} href={l.href} onClick={onNavigate} className="inline-flex items-center max-md:min-h-11 max-md:text-sm rounded-md border border-line-strong px-2 py-1 text-xs font-medium text-accent hover:bg-accent-soft">{l.label}</Link>)}
    </div>
  );
}

export function Sparkline({ values, color, width = 112, height = 30 }: { values: number[]; color: string; width?: number; height?: number }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i: number) => 3 + (i / (values.length - 1)) * (width - 6);
  const y = (v: number) => 4 + (1 - (v - min) / span) * (height - 8);
  const d = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return (
    <svg width={width} height={height} role="img" aria-label={`Trend over ${values.length} weeks`} className="shrink-0">
      <path d={d} fill="none" stroke="var(--line-strong)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r={3.5} fill={color} stroke="var(--panel)" strokeWidth={2} />
    </svg>
  );
}
