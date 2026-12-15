"use client";
import { ArrowDownUp, ArrowUpRight, ChevronRight, MapPinned, Search } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Area, ComposedChart, Line, Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AgentPanel, useLastRun } from "@/components/directors/AgentPanel";
import { CapacityPlanner } from "@/components/directors/CapacityPlanner";
import { DieselPanel, LateLoads, ReturnPlan, UnitLink } from "@/components/directors/DispatchPanels";
import { Page } from "@/components/layout/AppShell";
import { Sparkline, StatusBadge, statusColorVar } from "@/components/shared/bits";
import { useCompact } from "@/components/shared/useCompact";
import { ExceptionRow } from "@/components/shared/ExceptionRow";
import { Button, Card, SectionTitle, Sheet, Skeleton, Tag } from "@/components/ui";
import { config, directorBySlug, type AgentConfig } from "@/lib/config";
import { cents, num, pct, usd, usdRound } from "@/lib/format";
import { emptyMileCost, kpiStatus } from "@/lib/kpi";
import { COST_CATEGORIES, COST_LABELS, type LaneView } from "@/lib/kpi/derive";
import { loadDashboard, loadFleet, loadLaneDetail, loadOnTimeByTier, type Dashboard } from "@/lib/selectors";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useSession } from "@/lib/store/session";
import { formatDateTime, formatTime } from "@/lib/time";
import { useData } from "@/lib/useData";
import { loadHubTrends } from "@/lib/dispatch";
import { cn } from "@/lib/utils";
import styles from "./Dispatch.module.css";

const k = config.kpis;
const axis = { fontSize: 11, fill: "var(--muted)" };
const tip = { contentStyle: { background: "var(--panel)", border: "1px solid var(--line-strong)", borderRadius: 8, fontSize: 12, color: "var(--ink)" }, labelStyle: { color: "var(--ink)", fontWeight: 600 }, itemStyle: { color: "var(--ink-2)" } };
const th = "px-3 py-2 text-left text-xs font-medium whitespace-nowrap text-muted";
const td = "px-3 py-1.5 whitespace-nowrap";

function DeadheadTab({ d }: { d: Dashboard }) {
  const [open, setOpen] = useState<LaneView | null>(null);
  const [focus, setFocus] = useState("");
  const hubs = [...d.deadhead.hubs].sort((a, b) => b.deadhead - a.deadhead);
  const active = hubs.find((h) => h.hubId === focus);
  const lanes = active ? d.lanes.filter((l) => l.originHubId === active.hubId).sort((a, b) => b.emptyMiles - a.emptyMiles) : d.deadhead.worstLanes;
  const { data: trends } = useData("ops-hub-trends", loadHubTrends);
  const comparison = active ?? hubs[0];
  const series = d.deadhead.series.map((point) => ({
    ...point, hubDeadhead: trends?.[comparison.hubId]?.find((week) => week.week === point.week)?.deadhead,
  }));
  const upper = Math.max(k.deadhead.industry, hubs[0].deadhead);
  return (
    <div className="space-y-5">
      <ReturnPlan hub={hubs[0]} lanes={d.lanes} onOpen={setOpen} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="min-w-0">
          <div className="mb-2 flex items-baseline justify-between">
            <h3 className="text-sm font-semibold">Deadhead trend</h3>
            <span className="text-xs text-muted">Trailing 12 weeks</span>
          </div>
          <div className="h-[208px]">
            <ResponsiveContainer>
              <ComposedChart data={series} margin={{ top: 10, right: 12, bottom: 0, left: -22 }}>
                <defs>
                  <linearGradient id="fleet-empty-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--s1)" stopOpacity={0.26} />
                    <stop offset="100%" stopColor="var(--s1)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--grid)" vertical={false} />
                <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={{ stroke: "var(--line)" }} interval="preserveStartEnd" minTickGap={14} />
                <YAxis domain={[4, 10.5]} ticks={[4, 5, 6, 8, 10]} tick={axis} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} />
                <Tooltip {...tip} formatter={(v, n) => [pct(Number(v)), n]} labelFormatter={(l) => `Week ending ${l}`} />
                <ReferenceLine y={k.deadhead.target} stroke="var(--good)" strokeDasharray="4 4" />
                <ReferenceLine y={k.deadhead.industry} stroke="var(--muted)" strokeDasharray="2 4" />
                <Area type="monotone" dataKey="deadhead" name="Fleet" stroke="var(--s1)" strokeWidth={2.5}
                  fill="url(#fleet-empty-fill)" dot={{ r: 3, fill: "var(--s1)", stroke: "var(--panel)", strokeWidth: 1.5 }} activeDot={{ r: 5 }} animationDuration={550} />
                <Line type="monotone" dataKey="hubDeadhead" name={comparison.hub}
                  stroke="var(--s2)" strokeWidth={2} dot={{ r: 2.5, fill: "var(--s2)", stroke: "var(--panel)", strokeWidth: 1 }} activeDot={{ r: 5 }} animationDuration={450} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap items-center gap-3 pl-3 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1"><span className="size-1.5 rounded-full bg-[var(--s1)]" />Fleet</span>
            <span className="inline-flex items-center gap-1"><span className="size-1.5 rounded-full bg-[var(--s2)]" />{comparison.hub}</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-4 border-t border-dashed border-good" />Target {pct(k.deadhead.target)}</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-4 border-t border-dotted border-muted" />Industry ~{pct(k.deadhead.industry, 0)}</span>
          </div>
        </div>
        <div className="min-w-0">
          <div className="mb-2 flex items-baseline justify-between">
            <h3 className="text-sm font-semibold">Empty miles by hub</h3>
            <span className="text-xs text-muted">{d.weekLabel}</span>
          </div>
          {hubs.map((h, index) => {
            const status = kpiStatus("deadhead", h.deadhead);
            return (
              <button key={h.hubId} type="button" onClick={() => setFocus(focus === h.hubId ? "" : h.hubId)}
                aria-pressed={focus === h.hubId}
                className={cn("grid min-h-11 w-full grid-cols-[70px_1fr_44px_72px_12px] items-center gap-1 rounded-md px-1 py-2 text-left text-[13px] lg:min-h-0 lg:gap-2 lg:px-2 lg:text-xs transition-colors hover:bg-panel-2", focus === h.hubId && "bg-accent-soft")}>
                <span className="font-medium">{h.hub}</span>
                <span className="relative h-2 rounded bg-line/60">
                  <span className={cn(styles.bar, "absolute inset-y-0 left-0 rounded")} style={{ animationDelay: `${index * 45}ms`, width: `${100 * h.deadhead / upper}%`, background: status === "on_target" ? "var(--s1)" : statusColorVar(status) }} />
                  <span className="absolute -inset-y-1 w-px bg-ink-2" style={{ left: `${100 * k.deadhead.target / upper}%` }} />
                </span>
                <span className="text-right font-semibold">{pct(h.deadhead)}</span>
                <span className="text-right text-muted">{num(h.emptyMiles)} mi</span>
                <ChevronRight className={cn("size-3.5 text-muted motion-safe:transition-transform", focus === h.hubId && "rotate-90")} />
              </button>
            );
          })}
          <p className="mt-2 px-2 text-xs text-muted">Marker at {pct(k.deadhead.target)} · Select a hub to compare trends and filter lanes.</p>
        </div>
      </div>
      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold">{active ? `${active.hub} lanes` : "Top 10 lanes by empty miles"}</h3>
          {active && <Button size="sm" variant="ghost" onClick={() => setFocus("")}>Show fleet</Button>}
        </div>
        <div className="lg:hidden"><LaneList key={focus} lanes={lanes} onOpen={setOpen} /></div>
        <div className="hidden overflow-x-auto rounded-lg border border-line lg:block">
          <table className="w-full text-[13px]">
            <thead className="bg-panel-2"><tr>
              <th className={th}>Lane</th><th className={cn(th, "text-right")}>Loads</th><th className={cn(th, "text-right")}>Empty miles</th><th className={cn(th, "text-right")}>Deadhead</th>
              <th className={cn(th, "text-right")}>Cost at ${k.costPerMile.baseline.toFixed(2)}</th><th className={th}>vs. {pct(k.deadhead.target)} target</th>
            </tr></thead>
            <tbody>{lanes.map((l) => (
              <tr key={l.laneId} className="cursor-pointer border-t border-line hover:bg-panel-2" onClick={() => setOpen(l)}>
                <td className={cn(td, "font-medium text-ink")}><button type="button" className="inline-flex items-center gap-1 hover:text-accent">{l.lane}<ArrowUpRight size={12} className="text-muted" /></button></td>
                <td className={cn(td, "text-right")}>{l.loads}</td><td className={cn(td, "text-right")}>{num(l.emptyMiles)}</td>
                <td className={cn(td, "text-right")}>{pct(l.deadhead)}</td><td className={cn(td, "text-right")}>{usd(emptyMileCost(l.emptyMiles))}</td>
                <td className={td}><StatusBadge status={kpiStatus("deadhead", l.deadhead)} /></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
      <LaneDrawer lane={open} onClose={() => setOpen(null)} />
    </div>
  );
}

function CostTab({ d }: { d: Dashboard }) {
  const { mtd, last } = d.cost;
  const compact = useCompact();
  const data = [{ name: "Month to date", ...mtd.perMile, total: mtd.cpm }, { name: "Last month", ...last.perMile, total: last.cpm }];
  const colors = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)"];
  return (
    <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div>
        <h3 className="mb-2 text-sm font-semibold">Cost per mile · {d.cost.mtdLabel}</h3>
        {compact ? <div className="space-y-3">
          {data.map((row) => (
            <div key={row.name}>
              <div className="mb-1 flex items-center justify-between text-[13px]"><span>{row.name}</span><span className="font-semibold">{usd(row.total, 2)}</span></div>
              <div className="flex h-4 gap-px overflow-hidden rounded">
                {COST_CATEGORIES.map((key, i) => <div key={key} className={styles.bar} style={{ background: colors[i], width: `${100 * row[key] / 2.2}%` }} />)}
              </div>
            </div>
          ))}
        </div> : <div className="h-48">
          <ResponsiveContainer>
            <BarChart data={data} layout="vertical" margin={{ top: 16, right: 56, bottom: 0, left: 0 }} barCategoryGap={18}>
              <CartesianGrid stroke="var(--grid)" horizontal={false} />
              <XAxis type="number" domain={[0, 2.2]} ticks={[0, 0.5, 1, 1.5, 2]} tick={axis} tickLine={false} axisLine={{ stroke: "var(--line)" }} tickFormatter={(v) => `$${Number(v).toFixed(2)}`} />
              <YAxis type="category" dataKey="name" tick={{ ...axis, fill: "var(--ink-2)" }} tickLine={false} axisLine={false} width={100} />
              <Tooltip {...tip} cursor={{ fill: "var(--panel-2)" }} formatter={(v, n) => [`$${Number(v).toFixed(3)} per mile`, n]} />
              <Legend itemSorter={null} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span style={{ color: "var(--ink-2)" }}>{v}</span>} />
              <ReferenceLine x={k.costPerMile.baseline} stroke="var(--ink)" strokeDasharray="4 4" label={{ value: `Baseline $${k.costPerMile.baseline.toFixed(2)}`, position: "top", fontSize: 11, fill: "var(--ink-2)" }} />
              {COST_CATEGORIES.map((c, i) => (
                <Bar key={c} name={COST_LABELS[c]} dataKey={c} stackId="a" fill={colors[i]} stroke="var(--panel)" strokeWidth={2} animationDuration={500} radius={i === COST_CATEGORIES.length - 1 ? [0, 4, 4, 0] : 0}>
                  {i === COST_CATEGORIES.length - 1 && <LabelList dataKey="total" position="right" formatter={(v) => `$${Number(v).toFixed(2)}`} style={{ fontSize: 12, fill: "var(--ink)", fontWeight: 600 }} />}
                </Bar>
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>}
      </div>
      <div className="overflow-x-auto rounded-lg border border-line self-start">
        <table data-testid="cost-table" className={cn(styles.costs, "w-full text-[13px]")}>
          <thead className="bg-panel-2"><tr><th className={th}>Per mile</th><th className={cn(th, "text-right")}>{compact ? "MTD" : "Month to date"}</th><th className={cn(th, "text-right")}>{compact ? "Prior" : "Last month"}</th><th className={cn(th, "text-right")}>{compact ? "Δ" : "Change"}</th></tr></thead>
          <tbody>
            {COST_CATEGORIES.map((c, i) => { const dv = mtd.perMile[c] - last.perMile[c]; return (
              <tr key={c} className="border-t border-line"><td className={cn(td, "font-medium text-ink")}>{compact && <span className="mr-1.5 inline-block size-1.5 rounded-sm" style={{ background: colors[i] }} />}{COST_LABELS[c]}</td><td className={cn(td, "text-right")}>${mtd.perMile[c].toFixed(3)}</td><td className={cn(td, "text-right")}>${last.perMile[c].toFixed(3)}</td><td className={cn(td, "text-right")}>{cents(dv)}</td></tr>); })}
            <tr className="border-t border-line-strong bg-panel-2 font-semibold text-ink"><td className={td}>Total</td><td className={cn(td, "text-right")}>${mtd.cpm.toFixed(2)}</td><td className={cn(td, "text-right")}>${last.cpm.toFixed(2)}</td><td className={cn(td, "text-right")}>{cents(mtd.cpm - last.cpm)}</td></tr>
          </tbody>
        </table>
        <p className="border-t border-line px-3 py-2 text-[11px] text-muted">{num(mtd.miles)} miles month to date · Prior month {d.cost.lastLabel}.</p>
      </div>
      <div className="max-lg:order-first xl:col-span-2"><DieselPanel mtd={mtd} /></div>
    </div>
  );
}

function OnTimeTab({ d }: { d: Dashboard }) {
  const compact = useCompact();
  const { data: tiers } = useData("ontime-tier", loadOnTimeByTier);
  const hubs = d.onTime.hubs.map((h) => ({ ...h, status: kpiStatus("onTime", h.onTime) }));
  return (
    <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div>
        <h3 className="mb-2 text-sm font-semibold">On-time deliveries by hub · {d.weekLabel}</h3>
        {compact ? <div className="divide-y divide-line">
          {hubs.map((h) => (
            <div key={h.hubId} className="grid grid-cols-[80px_1fr_52px] items-center gap-3 py-3 text-sm">
              <span>{h.hub}</span>
              <div className="relative h-2 rounded bg-line/70">
                <span className={cn(styles.bar, "absolute inset-y-0 left-0 rounded")} style={{ width: `${Math.max(0, (h.onTime - 90) * 10)}%`, background: h.status === "on_target" ? "var(--s1)" : statusColorVar(h.status) }} />
                <span className="absolute -inset-y-1 w-px bg-ink" style={{ left: `${(k.onTime.target - 90) * 10}%` }} />
              </div>
              <span className="text-right font-semibold">{pct(h.onTime)}</span>
            </div>
          ))}
        </div> : <div className="h-60">
          <ResponsiveContainer>
            <BarChart data={hubs} margin={{ top: 18, right: 8, bottom: 0, left: -14 }}>
              <CartesianGrid stroke="var(--grid)" vertical={false} />
              <XAxis dataKey="hub" tick={axis} tickLine={false} axisLine={{ stroke: "var(--line)" }} />
              <YAxis domain={[90, 100]} tick={axis} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} allowDataOverflow />
              <Tooltip {...tip} cursor={{ fill: "var(--panel-2)" }} formatter={(v) => [pct(Number(v)), "On time"]} />
              <ReferenceLine y={k.onTime.target} stroke="var(--ink-2)" strokeDasharray="4 4" />
              <Bar dataKey="onTime" radius={[4, 4, 0, 0]} maxBarSize={44} animationDuration={500}>
                {hubs.map((h) => <Cell key={h.hubId} fill={h.status === "on_target" ? "var(--s1)" : statusColorVar(h.status)} />)}
                <LabelList dataKey="onTime" position="top" formatter={(v) => pct(Number(v))} style={{ fontSize: 11, fill: "var(--ink)", fontWeight: 600 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>}
        <p className="text-xs text-muted">Axis starts at 90% · Target {pct(k.onTime.target)}.</p>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold">By customer tier</h3>
        <div className="divide-y divide-line md:space-y-3 md:divide-y-0">
          {tiers ? tiers.map((t) => (
            <div key={t.tier} className="py-3 max-md:grid max-md:grid-cols-[1fr_auto] md:rounded-xl md:border md:border-line md:p-4">
              <div className="flex items-center gap-2 md:justify-between"><span className="text-sm font-medium text-ink-2">{t.tier}</span><StatusBadge status={kpiStatus("onTime", t.onTime)} /></div>
              <div className="text-base font-semibold text-ink md:mt-1 md:text-2xl">{pct(t.onTime)}</div>
              <div className="text-xs text-muted">{num(t.loads)} loads · target {pct(k.onTime.target)}</div>
            </div>
          )) : <><Skeleton className="h-24" /><Skeleton className="h-24" /></>}
        </div>
      </div>
      <div className="max-lg:order-first xl:col-span-2"><LateLoads /></div>
    </div>
  );
}

type SortKey = "lane" | "loads" | "loadedMiles" | "emptyMiles" | "deadhead" | "revenuePerMile" | "marketRate" | "rateIndex";
const COLS: { key: SortKey; label: string; right?: boolean; fmt: (l: LaneView) => string }[] = [
  { key: "lane", label: "Lane", fmt: (l) => l.lane },
  { key: "loads", label: "Loads", right: true, fmt: (l) => num(l.loads) },
  { key: "loadedMiles", label: "Loaded miles", right: true, fmt: (l) => num(l.loadedMiles) },
  { key: "emptyMiles", label: "Empty miles", right: true, fmt: (l) => num(l.emptyMiles) },
  { key: "deadhead", label: "Deadhead", right: true, fmt: (l) => pct(l.deadhead) },
  { key: "revenuePerMile", label: "Revenue / mile", right: true, fmt: (l) => `$${l.revenuePerMile.toFixed(2)}` },
  { key: "marketRate", label: "Market rate", right: true, fmt: (l) => `$${l.marketRate.toFixed(2)}` },
  { key: "rateIndex", label: "Rate index", right: true, fmt: (l) => l.rateIndex.toFixed(1) },
];

function LaneList({ lanes, onOpen, sortKey }: { lanes: LaneView[]; onOpen: (l: LaneView) => void; sortKey?: SortKey }) {
  const [limit, setLimit] = useState(sortKey ? 12 : 4);
  const col = COLS.find((c) => c.key === sortKey);
  return (
    <div className="divide-y divide-line">
      {lanes.slice(0, limit).map((l) => (
        <button key={l.laneId} onClick={() => onOpen(l)} className="flex w-full items-center gap-2 py-3 text-left active:bg-panel-2">
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-medium tracking-tight">{l.lane}</div>
            <div className="mt-1 text-xs text-muted">
              {num(l.loads)} loads · {num(l.emptyMiles)} empty mi
              {l.underpriced && <span className="block font-medium text-warn">Under market</span>}
            </div>
          </div>
          <div className="text-right">
            <div className={cn("text-sm font-semibold", kpiStatus("deadhead", l.deadhead) === "off_target" && "text-bad")}>{pct(l.deadhead)}</div>
            <div className="mt-1 text-xs text-muted">{col && !["lane", "loads", "emptyMiles", "deadhead"].includes(col.key) ? col.fmt(l) : usd(emptyMileCost(l.emptyMiles))}</div>
          </div>
          <ChevronRight size={15} className="shrink-0 text-muted" />
        </button>
      ))}
      {limit < lanes.length && <button className="min-h-11 w-full text-sm font-medium text-accent" onClick={() => setLimit(limit + 12)}>Show {Math.min(12, lanes.length - limit)} more lanes</button>}
    </div>
  );
}

function LaneDrawer({ lane, onClose }: { lane: LaneView | null; onClose: () => void }) {
  return (
    <Sheet open={!!lane} onOpenChange={(v) => !v && onClose()} title={lane?.lane ?? ""} description="Lane detail, last 7 days" testId="lane-drawer" width="max-w-3xl">
      {lane && <LaneBody lane={lane} />}
    </Sheet>
  );
}
function LaneBody({ lane }: { lane: LaneView }) {
  const { data } = useData(`lane:${lane.laneId}`, (role) => loadLaneDetail(role, lane.laneId));
  const compact = useCompact();
  const stats: [string, string, string][] = [
    ["Deadhead", pct(lane.deadhead), `target ${pct(k.deadhead.target)}`], ["On time, 4 weeks", pct(lane.onTime4wk), `target ${pct(k.onTime.target)}`],
    ["Rate index", lane.rateIndex.toFixed(1), `target ${k.rateIndex.target}+`], ["Your rate", `$${lane.revenuePerMile.toFixed(2)}`, `market $${lane.marketRate.toFixed(2)}`],
    ["Practical miles", num(lane.practicalMiles), "per load"], ["Loads", num(lane.loads), "last 7 days"],
  ];
  return (
    <div className="space-y-4 p-4 md:p-5">
      {lane.underpriced && <div className="rounded-lg bg-warn-soft px-3 py-2 text-[13px] text-warn">Premium service, priced under market. Repricing to market is worth about {usdRound(lane.annualValue)} a year.</div>}
      {compact && <p className="text-[13px] text-ink-2">{num(lane.loadedMiles)} loaded mi · {num(lane.emptyMiles)} empty mi · {usd(emptyMileCost(lane.emptyMiles))} empty cost</p>}
      <dl className="grid grid-cols-2 gap-2.5">{stats.map(([l, v, s]) => <div key={l} className="rounded-lg border border-line p-2.5"><dt className="text-[11px] text-muted">{l}</dt><dd className="text-lg font-semibold text-ink">{v}</dd><dd className="text-[11px] text-ink-2">{s}</dd></div>)}</dl>
      <div>
        <h3 className="mb-1.5 text-xs font-medium text-muted">Loads, last 7 days</h3>
        {data && compact ? (
          <div className="divide-y divide-line">
            {data.loads.map((l) => (
              <Link key={l.id} href={`/fleet?unit=${l.unit}`} prefetch={false} className="flex items-center justify-between gap-3 py-3 text-[13px]">
                <div><div className="text-sm font-medium">{l.customer}</div>
                  <p className="mt-1 text-xs text-muted">{l.id} · {formatDateTime(l.deliverAt)}</p>
                  <p className={cn("mt-1 text-xs", l.emptyReturn && "text-warn")}>{num(l.emptyMiles)} mi {l.emptyReturn ? "returned empty" : "empty"} · {l.onTime ? "On time" : "Late"}</p>
                </div>
                <span className="flex items-center gap-1 font-medium text-accent">{l.unit}<ArrowUpRight size={14} /></span>
              </Link>
            ))}
          </div>
        ) : data ? (
          <div className="max-h-[360px] overflow-auto rounded-lg border border-line">
            <table className="w-full text-xs"><thead className="sticky top-0 bg-panel-2"><tr><th className={th}>Load</th><th className={th}>Unit</th><th className={th}>Delivered</th><th className={th}>Customer</th><th className={cn(th, "text-right")}>Empty mi</th><th className={th}>On time</th></tr></thead>
              <tbody>{data.loads.map((l) => <tr key={l.id} className={cn("border-t border-line", l.emptyReturn && "bg-bad-soft/60")}><td className={cn(td, "font-mono")}>{l.id}</td><td className={td}><UnitLink unit={l.unit} /></td><td className={td}>{formatDateTime(l.deliverAt)}</td><td className={td}>{l.customer}</td><td className={cn(td, "text-right")}>{num(l.emptyMiles)}{l.emptyReturn ? " (returned empty)" : ""}</td><td className={td}>{l.onTime ? "Yes" : "Late"}</td></tr>)}</tbody></table>
          </div>
        ) : <Skeleton className="h-40" />}
      </div>
    </div>
  );
}

function LaneTable({ lanes }: { lanes: LaneView[] }) {
  const compact = useCompact("(max-width: 1023px)");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "emptyMiles", dir: -1 });
  const [q, setQ] = useState("");
  const [hub, setHub] = useState("");
  const [under, setUnder] = useState(false);
  const [open, setOpen] = useState<LaneView | null>(null);
  const rows = useMemo(() => lanes.filter((l) => (!q || l.lane.toLowerCase().includes(q.trim().toLowerCase())) && (!hub || l.originHubId === hub) && (!under || l.underpriced))
    .sort((a, b) => (sort.key === "lane" ? a.lane.localeCompare(b.lane) : a[sort.key] - b[sort.key]) * sort.dir), [lanes, q, hub, under, sort]);
  return (
    <>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <div className="relative max-lg:w-full"><Search aria-hidden className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" /><input type="search" aria-label="Filter lanes" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter lanes" className="h-11 w-full rounded-lg border border-line-strong bg-panel pr-2 pl-9 text-base lg:h-8 lg:w-52 lg:text-sm" /></div>
        <select aria-label="Origin hub" value={hub} onChange={(e) => setHub(e.target.value)} className="h-11 min-w-0 rounded-lg border border-line-strong bg-panel px-2 text-base max-lg:w-[36%] lg:h-8 lg:text-sm"><option value="">{compact ? "All hubs" : "All origin hubs"}</option>{config.hubs.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select>
        {compact && <div className="flex min-w-0 grow basis-[58%] gap-1">
          <select aria-label="Sort lanes by" className="h-11 min-w-0 flex-1 rounded-lg border border-line-strong bg-panel px-1 text-base" value={sort.key} onChange={(e) => setSort({ key: e.target.value as SortKey, dir: e.target.value === "lane" ? 1 : -1 })}>
            {COLS.map((col) => <option key={col.key} value={col.key}>{col.label}</option>)}
          </select>
          <button aria-label={sort.dir === -1 ? "Descending, switch to ascending" : "Ascending, switch to descending"} className="grid size-11 shrink-0 place-items-center rounded-lg border border-line-strong bg-panel" onClick={() => setSort({ ...sort, dir: sort.dir === 1 ? -1 : 1 })}>
            <span className="text-xl">{sort.dir === -1 ? "↓" : "↑"}</span>
          </button>
        </div>}
        <label className="flex min-h-11 items-center gap-2 text-sm text-ink-2 lg:min-h-0"><input type="checkbox" className="size-4 accent-accent" data-testid="lanes-underpriced" checked={under} onChange={(e) => setUnder(e.target.checked)} />{compact ? "Under market only" : "Premium lanes under market only"}</label>
        <span className="ml-auto text-xs text-muted">{rows.length} of {lanes.length} lanes</span>
      </div>
      <Card className="overflow-hidden">
        {compact ? <div className="px-3.5">
          <div className="flex justify-between gap-2 border-b border-line py-2 text-xs font-medium text-muted"><span>Lane · last 7 days</span><span>Deadhead · {["lane", "loads", "emptyMiles", "deadhead"].includes(sort.key) ? "empty cost" : COLS.find((c) => c.key === sort.key)?.label}</span></div>
          <LaneList lanes={rows} onOpen={setOpen} sortKey={sort.key} />
          {!rows.length && <button className="w-full py-4 text-sm text-accent" onClick={() => { setHub(""); setQ(""); setUnder(false); }}>No lanes match · Clear filters</button>}
        </div> : <div className="max-h-[440px] overflow-auto">
          <table data-testid="lane-table" className="w-full text-[13px]">
            <thead className="sticky top-0 z-10 bg-panel-2">
              <tr>{COLS.map((c) => (
                <th key={c.key} className={cn(th, c.right && "text-right")} aria-sort={sort.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
                  <button type="button" onClick={() => setSort({ key: c.key, dir: sort.key === c.key ? (sort.dir === 1 ? -1 : 1) : c.key === "lane" ? 1 : -1 })} className={cn("inline-flex items-center gap-1 hover:text-ink", sort.key === c.key && "text-ink")}>{c.label}<ArrowDownUp aria-hidden className="h-3 w-3" /></button>
                </th>))}<th className={th}></th></tr>
            </thead>
            <tbody>
              {!rows.length && <tr><td colSpan={COLS.length + 1} className="p-4 text-center text-muted">No lanes match. <button className="font-medium text-accent" onClick={() => { setHub(""); setQ(""); setUnder(false); }}>Clear filters</button></td></tr>}
              {rows.map((l) => (
                <tr key={l.laneId} tabIndex={0} onClick={() => setOpen(l)} onKeyDown={(e) => { if (e.key === "Enter") setOpen(l); }} className="cursor-pointer border-t border-line hover:bg-panel-2">
                  {COLS.map((c) => <td key={c.key} className={cn(td, c.right && "text-right", c.key === "lane" && "font-medium text-ink")}>{c.fmt(l)}</td>)}
                  <td className={td}>{l.underpriced ? <Tag className="border-warn/30 bg-warn-soft text-warn">Under market</Tag> : kpiStatus("deadhead", l.deadhead) === "off_target" ? <Tag className="border-bad/30 bg-bad-soft text-bad">High deadhead</Tag> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>}
      </Card>
      <LaneDrawer lane={open} onClose={() => setOpen(null)} />
    </>
  );
}

const STATUS_LABEL: Record<string, string> = { loaded: "Loaded", empty: "Running empty", at_hub: "At hub", in_shop: "In shop" };
function FleetTable({ initialUnit }: { initialUnit: string }) {
  const { data } = useData("fleet", loadFleet);
  const [q, setQ] = useState(initialUnit);
  const [status, setStatus] = useState("");
  const compact = useCompact("(max-width: 1023px)");
  const [pages, setPages] = useState(1);
  const limit = pages * (compact ? 12 : 50);
  const rows = (data ?? []).filter((r) => (!status || r.status === status) &&
    [r.unit, r.driver, r.location, r.load?.id, r.load?.customer].some((field) => field?.toLowerCase().includes(q.trim().toLowerCase())));
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative max-lg:w-full"><Search aria-hidden className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" /><input type="search" data-testid="fleet-search" aria-label="Search by unit number, driver, load or city" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Unit, driver, load or city" className="h-11 w-full rounded-lg border border-line-strong bg-panel pr-2 pl-9 text-base lg:h-8 lg:w-56 lg:text-sm" /></div>
        <select aria-label="Unit status" value={status} onChange={(e) => setStatus(e.target.value)} className="h-11 min-w-0 max-w-[48%] rounded-lg border border-line-strong bg-panel px-2 text-base lg:h-8 lg:text-sm">
          <option value="">All statuses</option>{Object.entries(STATUS_LABEL).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <span className="ml-auto text-xs text-muted">{data ? `${rows.length} of ${data.length} trucks` : ""}</span>
      </div>
      {data ? (
        <Card className="overflow-hidden">
          {compact ? <div className="divide-y divide-line">
            {rows.slice(0, limit).map((r) => (
              <Link key={r.unit} href={`/fleet?unit=${r.unit}`} className="block px-4 py-3 active:bg-panel-2" prefetch={false}>
                <div className="flex items-center justify-between gap-2 text-[15px] font-semibold">
                  <span className="inline-flex items-center gap-1 text-accent">Unit {r.unit}<ArrowUpRight size={14} /></span>
                  <span className={cn("text-[13px] font-medium", r.status === "empty" && "text-warn")}>{STATUS_LABEL[r.status]}</span>
                </div>
                <p className="mt-1 text-[13px]">{r.location} · {r.hoursRemaining.toFixed(1)} h left</p>
                <p className="mt-1 text-xs text-muted">{r.driver} · {r.load ? `${r.load.id} · ${r.load.lane} · ETA ${formatDateTime(r.load.eta)}` : "No load"}</p>
              </Link>
            ))}
            {!rows.length && <button className="w-full py-4 text-sm text-accent" onClick={() => { setQ(""); setStatus(""); }}>No trucks match · Clear filters</button>}
          </div> : <div className="max-h-[420px] overflow-auto">
            <table data-testid="fleet-table" className="w-full text-[13px]">
              <thead className="sticky top-0 bg-panel-2"><tr>{["Unit", "Driver", "Status", "Last known location", "Current load", "ETA", "Hours left"].map((h, i) => <th key={h} className={cn(th, i === 6 && "text-right")}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.slice(0, limit).map((r) => (
                  <tr key={r.unit} className="border-t border-line">
                    <td className={cn(td, "font-mono font-semibold text-ink")}><UnitLink unit={r.unit} /></td><td className={td}>{r.driver}</td><td className={td}>{STATUS_LABEL[r.status]}</td><td className={td}>{r.location}</td>
                    <td className={td}>{r.load ? <><span className="font-mono">{r.load.id}</span> · {r.load.lane}</> : <span className="text-muted">None</span>}</td>
                    <td className={td}>{r.load ? formatDateTime(r.load.eta) : ""}</td><td className={cn(td, "text-right")}>{r.hoursRemaining.toFixed(1)}</td>
                  </tr>
                ))}
                {!rows.length && <tr><td colSpan={7} className="px-3 py-6 text-center text-sm text-muted">No truck matches the current filters.</td></tr>}
              </tbody>
            </table>
          </div>}
          {rows.length > limit && <div className="flex items-center justify-between border-t border-line px-3 py-2 text-xs text-muted">Showing {limit} of {rows.length}
            <Button size="sm" onClick={() => setPages(pages + 1)}>Show more</Button></div>}
        </Card>
      ) : <Skeleton className="h-72" />}
    </>
  );
}

function AgentCard({ a, onOpen }: { a: AgentConfig; onOpen: () => void }) {
  const last = useLastRun(a.id);
  return (
    <button type="button" onClick={onOpen} data-testid={`agent-${a.id}`} className="rounded-xl border border-line bg-panel p-3.5 text-left hover:border-accent">
      <div className="flex items-center justify-between gap-2"><span className="text-[15px] font-semibold text-ink lg:text-sm">{a.name}</span><ChevronRight size={16} className="text-muted" /></div>
      <p className="mt-1 line-clamp-2 text-xs text-ink-2">{a.watches}</p>
      <div className="mt-2 flex items-center justify-between text-xs text-muted"><span>{last ? `Last run ${formatTime(last)}` : a.cadence}</span><span className="font-medium text-ink-2">Running</span></div>
    </button>
  );
}

type TabId = "deadhead" | "workforce" | "cost" | "ontime";
const tabs = [
  { id: "deadhead", label: "Deadhead", key: "deadhead" },
  { id: "workforce", label: "Workforce 105", key: "workforce105" },
  { id: "cost", label: "Cost per mile", key: "costPerMile" },
  { id: "ontime", label: "On-time", key: "onTime" },
] as const;

function MetricTabs({ d, tab, onChange }: { d: Dashboard; tab: TabId; onChange: (tab: TabId) => void }) {
  return (
    <div data-demo="ops-kpis" role="tablist" aria-label="KPI" className="grid grid-cols-2 overflow-hidden rounded-t-xl border-b border-line md:grid-cols-4">
      {tabs.map((t) => {
        const metric = d.tiles.find((tile) => tile.id === t.key)!;
        return (
          <button key={t.id} role="tab" type="button" aria-selected={t.id === tab} aria-controls="ops-panel"
            data-testid={`tab-${t.id}`} onClick={() => onChange(t.id)} id={`ops-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onKeyDown={(e) => {
              const index = tabs.indexOf(t);
              const direction = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
              if (!direction && e.key !== "Home" && e.key !== "End") return;
              e.preventDefault();
              const next = tabs[e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (index + direction + tabs.length) % tabs.length];
              document.getElementById(`ops-${next.id}`)?.focus();
              onChange(next.id);
            }}
            className={cn("border-r border-b-2 border-r-line px-3 py-2.5 lg:py-3 text-left transition-colors last:border-r-0 focus-visible:outline-offset-[-3px] xl:px-5",
              tab === t.id ? "border-b-accent bg-accent-soft/45" : "border-b-transparent hover:bg-panel-2")}>
            <span className={cn("block text-xs font-semibold", tab === t.id ? "text-accent" : "text-ink-2")}>{t.label}</span>
            <span className="flex items-center justify-between gap-2 lg:mt-1">
              <span className={cn("text-xl font-semibold tracking-tight xl:text-2xl", metric.status === "off_target" ? "text-bad lg:text-ink" : metric.status === "watch" ? "text-warn lg:text-ink" : "text-ink")} data-testid={`ops-${t.id}-value`}>{metric.display}</span>
              <span className="hidden xl:block"><Sparkline values={metric.series} color={statusColorVar(metric.status)} width={72} height={26} /></span>
            </span>
            <span className="mt-0.5 block text-xs text-muted lg:text-[11px]">{metric.target}<span className="hidden sm:inline"> · {metric.period}</span></span>
          </button>
        );
      })}
    </div>
  );
}

const sections = { kpis: "Overview", lanes: "Lanes", fleet: "Fleet", alerts: "Alerts" };

export function OperationsPage() {
  const sp = useSearchParams();
  const router = useRouter();
  const compact = useCompact("(max-width: 1023px)");
  const [section, setSection] = useState("kpis");
  useEffect(() => {
    const sync = () => {
      const id = location.hash.split("#").at(-1);
      setSection(id && Object.hasOwn(sections, id) ? id : sp.get("unit") ? "fleet" : "kpis");
    };
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, [sp]);
  const navigate = (id: string) => {
    setSection(id);
    const query = sp.toString();
    router.replace(`/directors/operations${query ? "?" + query : ""}#${id}`, { scroll: false });
  };
  const brain = useSession((s) => s.brain);
  const { data } = useData("dashboard", loadDashboard);
  const [agent, setAgent] = useState<string | null>(null);
  const tab = (["deadhead", "workforce", "cost", "ontime"].includes(sp.get("tab") ?? "") ? sp.get("tab") : "deadhead") as TabId;
  const director = directorBySlug("operations")!;
  const ex = brain.exceptions.filter((e) => e.directorSlug === "operations");
  const health = ex.some((e) => e.severity === "high") ? "off_target" : ex.length ? "watch" : "on_target";
  const opsPending = useApprovalsStore((s) => s.approvals.filter((a) => a.status === "pending" && a.directorSlug === "operations").length);
  const dh = data?.deadhead;
  const worst = dh ? [...dh.hubs].sort((a, b) => b.deadhead - a.deadhead)[0] : undefined;
  const shortHub = data?.workforce.points.filter((p) => p.weekOffset === 1).sort((a, b) => a.pct - b.pct)[0];
  const selectTab = (next: TabId) => router.replace(`/directors/operations?tab=${next}#kpis`, { scroll: false });
  return (
    <Page title={compact ? "Operations" : "Operations Director"} sub={`${config.hubs.length} hubs · ${num(config.fleet.trucks)} tractors · ${num(config.fleet.drivers)} drivers`} right={!compact &&
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/approvals" className="text-xs font-medium text-ink-2 hover:text-accent">{opsPending} pending {opsPending === 1 ? "decision" : "decisions"}</Link>
        <Link href="/fleet" className="inline-flex h-9 items-center gap-2 rounded-lg border border-line-strong bg-panel px-3 text-sm font-medium hover:bg-panel-2">
          <MapPinned size={15} className="text-accent" />Fleet map
        </Link>
      </div>}>
      <nav className="mb-4 flex items-stretch justify-between gap-1 border-b border-line lg:hidden" aria-label="Operations sections">
        {Object.entries(sections).map(([id, label]) => (
          <button key={id} type="button" onClick={() => navigate(id)} aria-pressed={section === id}
            className={cn("min-h-11 grow border-b-2 px-1 text-sm font-medium transition-colors", id === section ? "border-accent font-semibold text-accent" : "border-transparent text-muted")}>
            {label}{id === "alerts" && !!ex.length && <span className="ml-1 text-xs"> {ex.length}</span>}
          </button>
        ))}
      </nav>
      <div className="mb-4 hidden flex-wrap items-center gap-x-3 gap-y-2 lg:flex" data-testid="ops-summary">
        <StatusBadge status={health} label={`${ex.length} open exceptions`} />
        {data && dh && worst && shortHub ? (
          <div className="text-[13px] leading-relaxed text-ink-2">
            <button onClick={() => selectTab("deadhead")} className="font-semibold text-ink hover:text-accent">{worst.hub}</button> ran {pct(worst.deadhead)} empty.
            {" "}<button onClick={() => selectTab("workforce")} className="font-semibold text-ink hover:text-accent">{shortHub.hub}</button> needs {shortHub.gapLoads} more load slots next week.
            {" "}<button onClick={() => selectTab("workforce")} className="inline-flex items-center gap-0.5 font-medium text-accent hover:underline">Plan coverage <ChevronRight size={13} /></button>
          </div>
        ) : <Skeleton className="h-4 w-1/2" />}
      </div>
      <section id="kpis" aria-label="KPIs" className={cn("mb-6 scroll-mt-4", section !== "kpis" && "hidden lg:block")}>
        <Card>
          {data ? (
            <>
              <MetricTabs d={data} tab={tab} onChange={selectTab} />
              <div key={tab} className={cn(styles.panel, "min-w-0 p-4 xl:p-5")} role="tabpanel" id="ops-panel" aria-labelledby={`ops-${tab}`}>
                {tab === "deadhead" ? <DeadheadTab d={data} /> : tab === "workforce" ? <CapacityPlanner d={data} /> : tab === "cost" ? <CostTab d={data} /> : <OnTimeTab d={data} />}
              </div>
            </>
          ) : <Skeleton className="h-96" />}
        </Card>
      </section>

      <section id="lanes" className={cn("mb-6 scroll-mt-4", section !== "lanes" && "hidden lg:block")}>
        <SectionTitle title="Lane performance" sub="Last 7 days · Select a lane to inspect delivered loads." />
        {data ? <LaneTable lanes={data.lanes} /> : <Skeleton className="h-80" />}
      </section>

      <section id="alerts" className={cn("mb-6", section !== "alerts" && "hidden lg:block")}>
        <Link href="/approvals" className="mb-4 flex min-h-12 items-center justify-between rounded-xl border border-line bg-panel px-4 text-sm font-medium text-accent lg:hidden">
          {opsPending} pending {opsPending === 1 ? "decision" : "decisions"} <ChevronRight size={16} />
        </Link>
        <SectionTitle title="Exceptions for Operations" />
        <Card><ul className="divide-y divide-line">{ex.map((e) => <ExceptionRow key={e.id} e={e} showDirector={false} />)}{brain.ready && !ex.length && <li className="p-4 text-sm text-muted">Nothing flagged.</li>}</ul></Card>
      </section>

      <section className={cn("mb-6", section !== "alerts" && "hidden lg:block")}>
        <SectionTitle title="Operations agents" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{director.agents.map((a) => <AgentCard key={a.id} a={a} onOpen={() => setAgent(a.id)} />)}</div>
      </section>

      <section id="fleet" className={cn("mb-10 scroll-mt-4", section !== "fleet" && "hidden lg:block")}>
        <Link href="/fleet" className="mb-3 flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-panel text-sm font-medium text-accent lg:hidden">
          <MapPinned size={16} />Open fleet map
        </Link>
        <SectionTitle title="Fleet snapshot" sub={`As of ${formatTime(config.clock.now)} Eastern · Select a unit to track it on the map.`} />
        <FleetTable key={sp.get("unit")} initialUnit={sp.get("unit") ?? ""} />
      </section>
      <AgentPanel agentId={agent} onClose={() => setAgent(null)} />
    </Page>
  );
}
