"use client";
import { ArrowDownUp, Bot, Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AgentPanel, useLastRun } from "@/components/directors/AgentPanel";
import { Page } from "@/components/layout/AppShell";
import { StatusBadge, statusColorVar } from "@/components/shared/bits";
import { ExceptionRow } from "@/components/shared/ExceptionRow";
import { Card, SectionTitle, SegTabs, Sheet, Skeleton, Tag } from "@/components/ui";
import { config, directorBySlug, type AgentConfig } from "@/lib/config";
import { num, pct, usd } from "@/lib/format";
import { emptyMileCost, kpiStatus } from "@/lib/kpi";
import { COST_CATEGORIES, COST_LABELS, type LaneView } from "@/lib/kpi/derive";
import { loadDashboard, loadFleet, loadLaneDetail, loadOnTimeByTier, type Dashboard } from "@/lib/selectors";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useSession } from "@/lib/store/session";
import { formatDateTime, formatTime } from "@/lib/time";
import { useData } from "@/lib/useData";
import { cn } from "@/lib/utils";

const k = config.kpis;
const axis = { fontSize: 11, fill: "var(--muted)" };
const tip = { contentStyle: { background: "var(--panel)", border: "1px solid var(--line-strong)", borderRadius: 8, fontSize: 12, color: "var(--ink)" }, labelStyle: { color: "var(--ink)", fontWeight: 600 }, itemStyle: { color: "var(--ink-2)" } };
const th = "px-3 py-2 text-left text-xs font-medium whitespace-nowrap text-muted";
const td = "px-3 py-1.5 whitespace-nowrap";

function DeadheadTab({ d }: { d: Dashboard }) {
  const hubs = d.deadhead.hubs.map((h) => ({ ...h, status: kpiStatus("deadhead", h.deadhead) }));
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <div>
        <div className="mb-1 flex items-baseline gap-2"><span data-testid="ops-deadhead-value" className="text-3xl font-semibold text-ink">{pct(d.deadhead.fleet)}</span><span className="text-sm text-ink-2">fleet deadhead, last 7 days · target {pct(k.deadhead.target)}</span></div>
        <h3 className="mb-2 text-xs font-medium text-muted">12-week trend, fleet deadhead %. The axis starts at 4%.</h3>
        <div className="h-60">
          <ResponsiveContainer>
            <LineChart data={d.deadhead.series} margin={{ top: 8, right: 96, bottom: 0, left: -18 }}>
              <CartesianGrid stroke="var(--grid)" vertical={false} />
              <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={{ stroke: "var(--line)" }} interval={1} />
              <YAxis domain={[4, 10.5]} ticks={[4, 5, 6, 7, 8, 9, 10]} tick={axis} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} />
              <Tooltip {...tip} formatter={(v) => [pct(Number(v)), "Deadhead"]} labelFormatter={(l) => `Week ending ${l}`} />
              <ReferenceLine y={k.deadhead.target} stroke="var(--ink-2)" strokeDasharray="4 4" label={{ value: `Target ${pct(k.deadhead.target)}`, position: "right", fontSize: 11, fill: "var(--ink-2)" }} />
              <ReferenceLine y={k.deadhead.industry} stroke="var(--muted)" strokeDasharray="2 4" label={{ value: "Industry ~10%", position: "right", fontSize: 11, fill: "var(--muted)" }} />
              <Line type="monotone" dataKey="deadhead" stroke="var(--s1)" strokeWidth={2} dot={{ r: 3, fill: "var(--s1)", stroke: "var(--panel)", strokeWidth: 2 }} activeDot={{ r: 5 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div>
        <h3 className="mt-1 mb-2 text-xs font-medium text-muted">By hub, last 7 days. The dashed line is the {pct(k.deadhead.target)} target.</h3>
        <div className="h-[274px]">
          <ResponsiveContainer>
            <BarChart data={hubs} margin={{ top: 18, right: 8, bottom: 0, left: -18 }}>
              <CartesianGrid stroke="var(--grid)" vertical={false} />
              <XAxis dataKey="hub" tick={axis} tickLine={false} axisLine={{ stroke: "var(--line)" }} />
              <YAxis tick={axis} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} />
              <Tooltip {...tip} cursor={{ fill: "var(--panel-2)" }} formatter={(v, _n, p) => [`${pct(Number(v))} · ${num((p.payload as { emptyMiles: number }).emptyMiles)} empty miles`, "Deadhead"]} />
              <ReferenceLine y={k.deadhead.target} stroke="var(--ink-2)" strokeDasharray="4 4" />
              <Bar dataKey="deadhead" radius={[4, 4, 0, 0]} maxBarSize={44} isAnimationActive={false}>
                {hubs.map((h) => <Cell key={h.hubId} fill={h.status === "on_target" ? "var(--s1)" : statusColorVar(h.status)} />)}
                <LabelList dataKey="deadhead" position="top" formatter={(v) => pct(Number(v))} style={{ fontSize: 11, fill: "var(--ink)", fontWeight: 600 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="text-[11px] text-muted">Blue bars are at or under target. Amber and red bars are over it.</p>
      </div>
      <div className="xl:col-span-2">
        <h3 className="mb-2 text-xs font-medium text-muted">Ten worst lanes by empty miles, last 7 days</h3>
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-[13px]">
            <thead className="bg-panel-2"><tr><th className={th}>Lane</th><th className={cn(th, "text-right")}>Loads</th><th className={cn(th, "text-right")}>Empty miles</th><th className={cn(th, "text-right")}>Deadhead</th><th className={cn(th, "text-right")}>Cost at ${k.costPerMile.baseline.toFixed(2)}</th><th className={th}>Against {pct(k.deadhead.target)} target</th></tr></thead>
            <tbody>{d.deadhead.worstLanes.map((l) => (
              <tr key={l.laneId} className="border-t border-line"><td className={cn(td, "font-medium text-ink")}>{l.lane}</td><td className={cn(td, "text-right")}>{l.loads}</td><td className={cn(td, "text-right")}>{num(l.emptyMiles)}</td><td className={cn(td, "text-right")}>{pct(l.deadhead)}</td><td className={cn(td, "text-right")}>{usd(emptyMileCost(l.emptyMiles))}</td><td className={td}><StatusBadge status={kpiStatus("deadhead", l.deadhead)} /></td></tr>
            ))}</tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function WorkforceTab({ d }: { d: Dashboard }) {
  const pts = d.workforce.points;
  const short = pts.filter((p) => p.status !== "on_target").sort((a, b) => a.pct - b.pct)[0];
  const next = pts.filter((p) => p.weekOffset === 1);
  return (
    <div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]">
      <div>
        <h3 className="mb-2 text-xs font-medium text-muted">Capacity as a percent of contracted demand, next four weeks. Target {k.workforce105.target}%.</h3>
        <div className="overflow-x-auto rounded-lg border border-line">
          <table data-testid="workforce-grid" className="w-full text-[13px]">
            <thead className="bg-panel-2"><tr><th className={th}>Hub</th>{d.workforce.weeks.map((w) => <th key={w.offset} className={cn(th, "text-right")}>{w.label}</th>)}</tr></thead>
            <tbody>
              {config.hubs.map((h) => (
                <tr key={h.id} className="border-t border-line">
                  <td className={cn(td, "font-medium text-ink")}>{h.name}</td>
                  {d.workforce.weeks.map((w) => {
                    const p = pts.find((x) => x.hubId === h.id && x.weekOffset === w.offset)!;
                    return (
                      <td key={w.offset} className={cn(td, "text-right", p.status !== "on_target" && "bg-bad-soft")}>
                        <div className="flex items-center justify-end gap-2"><span className="text-[11px] text-muted">{p.capacityLoads} / {p.demandLoads}</span><span className="w-14 font-semibold text-ink">{pct(p.pct)}</span>{p.status !== "on_target" ? <StatusBadge status={p.status} label="Short" /> : <span className="w-[52px]" />}</div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-1.5 text-[11px] text-muted">Each cell: capacity in loads / contracted loads, then the percent. Fleet next week: {pct(d.workforce.fleetNext)}.</p>
        <h3 className="mt-5 mb-2 text-xs font-medium text-muted">Next week by hub, in loads</h3>
        <div className="h-52">
          <ResponsiveContainer>
            <BarChart data={next} margin={{ top: 4, right: 8, bottom: 0, left: -14 }} barGap={2}>
              <CartesianGrid stroke="var(--grid)" vertical={false} />
              <XAxis dataKey="hub" tick={axis} tickLine={false} axisLine={{ stroke: "var(--line)" }} />
              <YAxis tick={axis} tickLine={false} axisLine={false} />
              <Tooltip {...tip} cursor={{ fill: "var(--panel-2)" }} />
              <Legend itemSorter={null} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: "var(--ink-2)" }} formatter={(v) => <span style={{ color: "var(--ink-2)" }}>{v}</span>} />
              <Bar name="Driver capacity" dataKey="capacityLoads" fill="var(--s1)" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
              <Bar name="Contracted demand" dataKey="demandLoads" fill="var(--s2)" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div>
        {short ? (
          <div data-testid="workforce-gap" className="rounded-xl border border-bad/30 bg-bad-soft/50 p-4">
            <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold text-ink">{short.hub}, {d.workforce.weeks.find((w) => w.offset === short.weekOffset)?.label.toLowerCase()}</h3><StatusBadge status={short.status} label={`${pct(short.pct)} of demand`} /></div>
            <p className="mt-1 text-[13px] text-ink-2">{short.gapLoads} loads short of {k.workforce105.target}%. What is behind the gap:</p>
            <ul className="mt-3 space-y-2 text-[13px]">
              {[
                { n: short.timeOff, label: "drivers on time off", loads: short.timeOff * short.loadsPerDriver },
                { n: short.trucksInShop, label: "trucks in the shop", loads: short.trucksInShop * short.loadsPerDriver },
                { n: short.hosLimited, label: "drivers limited by hours of service", loads: short.hosLimited * 0.5 * short.loadsPerDriver },
              ].map((r) => (
                <li key={r.label} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-panel px-3 py-2">
                  <span><span className="mr-1.5 text-lg font-semibold text-ink">{r.n}</span>{r.label}</span><span className="text-xs text-muted">about {r.loads.toFixed(1)} loads</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-ink-2">{short.rostered} drivers rostered. Each available driver covers about {short.loadsPerDriver} loads a week. No new hires assumed.</p>
          </div>
        ) : <Card className="p-4 text-sm text-ink-2">Every hub clears {k.workforce105.target}% for the next four weeks.</Card>}
      </div>
    </div>
  );
}

function CostTab({ d }: { d: Dashboard }) {
  const { mtd, last } = d.cost;
  const data = [{ name: "Month to date", ...mtd.perMile, total: mtd.cpm }, { name: "Last month", ...last.perMile, total: last.cpm }];
  const colors = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)"];
  return (
    <div className="grid gap-5 xl:grid-cols-[1.3fr_1fr]">
      <div>
        <div className="mb-1 flex items-baseline gap-2"><span className="text-3xl font-semibold text-ink">${mtd.cpm.toFixed(2)}</span><span className="text-sm text-ink-2">per mile, month to date ({d.cost.mtdLabel}) · baseline ${k.costPerMile.baseline.toFixed(2)}</span></div>
        <h3 className="mb-2 text-xs font-medium text-muted">Cost per mile by category, in dollars</h3>
        <div className="h-48">
          <ResponsiveContainer>
            <BarChart data={data} layout="vertical" margin={{ top: 16, right: 56, bottom: 0, left: 24 }} barCategoryGap={18}>
              <CartesianGrid stroke="var(--grid)" horizontal={false} />
              <XAxis type="number" domain={[0, 2.2]} ticks={[0, 0.5, 1, 1.5, 2]} tick={axis} tickLine={false} axisLine={{ stroke: "var(--line)" }} tickFormatter={(v) => `$${Number(v).toFixed(2)}`} />
              <YAxis type="category" dataKey="name" tick={{ ...axis, fill: "var(--ink-2)" }} tickLine={false} axisLine={false} width={86} />
              <Tooltip {...tip} cursor={{ fill: "var(--panel-2)" }} formatter={(v, n) => [`$${Number(v).toFixed(3)} per mile`, n]} />
              <Legend itemSorter={null} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span style={{ color: "var(--ink-2)" }}>{v}</span>} />
              <ReferenceLine x={k.costPerMile.baseline} stroke="var(--ink)" strokeDasharray="4 4" label={{ value: `Baseline $${k.costPerMile.baseline.toFixed(2)}`, position: "top", fontSize: 11, fill: "var(--ink-2)" }} />
              {COST_CATEGORIES.map((c, i) => (
                <Bar key={c} name={COST_LABELS[c]} dataKey={c} stackId="a" fill={colors[i]} stroke="var(--panel)" strokeWidth={2} isAnimationActive={false} radius={i === COST_CATEGORIES.length - 1 ? [0, 4, 4, 0] : 0}>
                  {i === COST_CATEGORIES.length - 1 && <LabelList dataKey="total" position="right" formatter={(v) => `$${Number(v).toFixed(2)}`} style={{ fontSize: 12, fill: "var(--ink)", fontWeight: 600 }} />}
                </Bar>
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="overflow-x-auto rounded-lg border border-line self-start">
        <table data-testid="cost-table" className="w-full text-[13px]">
          <thead className="bg-panel-2"><tr><th className={th}>Per mile</th><th className={cn(th, "text-right")}>Month to date</th><th className={cn(th, "text-right")}>Last month</th><th className={cn(th, "text-right")}>Change</th></tr></thead>
          <tbody>
            {COST_CATEGORIES.map((c) => { const dv = mtd.perMile[c] - last.perMile[c]; return (
              <tr key={c} className="border-t border-line"><td className={cn(td, "font-medium text-ink")}>{COST_LABELS[c]}</td><td className={cn(td, "text-right")}>${mtd.perMile[c].toFixed(3)}</td><td className={cn(td, "text-right")}>${last.perMile[c].toFixed(3)}</td><td className={cn(td, "text-right")}>{dv >= 0 ? "+" : "-"}{Math.abs(dv * 100).toFixed(1)}¢</td></tr>); })}
            <tr className="border-t border-line-strong bg-panel-2 font-semibold text-ink"><td className={td}>Total</td><td className={cn(td, "text-right")}>${mtd.cpm.toFixed(2)}</td><td className={cn(td, "text-right")}>${last.cpm.toFixed(2)}</td><td className={cn(td, "text-right")}>+{((mtd.cpm - last.cpm) * 100).toFixed(1)}¢</td></tr>
          </tbody>
        </table>
        <p className="border-t border-line px-3 py-2 text-[11px] text-muted">{num(mtd.miles)} miles month to date. Last month: {d.cost.lastLabel}.</p>
      </div>
    </div>
  );
}

function OnTimeTab({ d }: { d: Dashboard }) {
  const { data: tiers } = useData("ontime-tier", loadOnTimeByTier);
  const hubs = d.onTime.hubs.map((h) => ({ ...h, status: kpiStatus("onTime", h.onTime) }));
  return (
    <div className="grid gap-5 xl:grid-cols-[1.3fr_1fr]">
      <div>
        <div className="mb-1 flex items-baseline gap-2"><span className="text-3xl font-semibold text-ink">{pct(d.onTime.fleet)}</span><span className="text-sm text-ink-2">on time, last 7 days · target {pct(k.onTime.target)}</span></div>
        <h3 className="mb-2 text-xs font-medium text-muted">By origin hub. The dashed line is the target.</h3>
        <div className="h-60">
          <ResponsiveContainer>
            <BarChart data={hubs} margin={{ top: 18, right: 8, bottom: 0, left: -14 }}>
              <CartesianGrid stroke="var(--grid)" vertical={false} />
              <XAxis dataKey="hub" tick={axis} tickLine={false} axisLine={{ stroke: "var(--line)" }} />
              <YAxis domain={[90, 100]} tick={axis} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} allowDataOverflow />
              <Tooltip {...tip} cursor={{ fill: "var(--panel-2)" }} formatter={(v) => [pct(Number(v)), "On time"]} />
              <ReferenceLine y={k.onTime.target} stroke="var(--ink-2)" strokeDasharray="4 4" />
              <Bar dataKey="onTime" radius={[4, 4, 0, 0]} maxBarSize={44} isAnimationActive={false}>
                {hubs.map((h) => <Cell key={h.hubId} fill={h.status === "on_target" ? "var(--s1)" : statusColorVar(h.status)} />)}
                <LabelList dataKey="onTime" position="top" formatter={(v) => pct(Number(v))} style={{ fontSize: 11, fill: "var(--ink)", fontWeight: 600 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="text-[11px] text-muted">The axis starts at 90% so small differences are visible. Blue bars meet the target.</p>
      </div>
      <div>
        <h3 className="mb-2 text-xs font-medium text-muted">By customer tier, last 7 days</h3>
        <div className="space-y-3">
          {tiers ? tiers.map((t) => (
            <div key={t.tier} className="rounded-xl border border-line p-4">
              <div className="flex items-center justify-between"><span className="text-sm font-medium text-ink-2">{t.tier}</span><StatusBadge status={kpiStatus("onTime", t.onTime)} /></div>
              <div className="mt-1 text-2xl font-semibold text-ink">{pct(t.onTime)}</div>
              <div className="text-xs text-muted">{num(t.loads)} loads · target {pct(k.onTime.target)}</div>
            </div>
          )) : <><Skeleton className="h-24" /><Skeleton className="h-24" /></>}
        </div>
      </div>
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

function LaneDrawer({ lane, onClose }: { lane: LaneView | null; onClose: () => void }) {
  return (
    <Sheet open={!!lane} onOpenChange={(v) => !v && onClose()} title={lane?.lane ?? ""} description="Lane detail, last 7 days" testId="lane-drawer" width="max-w-lg">
      {lane && <LaneBody lane={lane} />}
    </Sheet>
  );
}
function LaneBody({ lane }: { lane: LaneView }) {
  const { data } = useData(`lane:${lane.laneId}`, (role) => loadLaneDetail(role, lane.laneId));
  const stats: [string, string, string][] = [
    ["Deadhead", pct(lane.deadhead), `target ${pct(k.deadhead.target)}`], ["On time, 4 weeks", pct(lane.onTime4wk), `target ${pct(k.onTime.target)}`],
    ["Rate index", lane.rateIndex.toFixed(1), `target ${k.rateIndex.target}+`], ["Your rate", `$${lane.revenuePerMile.toFixed(2)}`, `market $${lane.marketRate.toFixed(2)}`],
    ["Practical miles", num(lane.practicalMiles), "per load"], ["Loads", num(lane.loads), "last 7 days"],
  ];
  return (
    <div className="space-y-4 px-5 py-5">
      {lane.underpriced && <div className="rounded-lg bg-warn-soft px-3 py-2 text-[13px] text-warn">Premium service, priced under market. Repricing to market is worth about {usd(Math.round(lane.annualValue / 1000) * 1000)} a year.</div>}
      <dl className="grid grid-cols-2 gap-2.5">{stats.map(([l, v, s]) => <div key={l} className="rounded-lg border border-line p-2.5"><dt className="text-[11px] text-muted">{l}</dt><dd className="text-lg font-semibold text-ink">{v}</dd><dd className="text-[11px] text-ink-2">{s}</dd></div>)}</dl>
      <div>
        <h3 className="mb-1.5 text-xs font-medium text-muted">Loads, last 7 days</h3>
        {data ? (
          <div className="max-h-[360px] overflow-auto rounded-lg border border-line">
            <table className="w-full text-xs"><thead className="sticky top-0 bg-panel-2"><tr><th className={th}>Load</th><th className={th}>Delivered</th><th className={th}>Customer</th><th className={cn(th, "text-right")}>Empty mi</th><th className={th}>On time</th></tr></thead>
              <tbody>{data.loads.map((l) => <tr key={l.id} className={cn("border-t border-line", l.emptyReturn && "bg-bad-soft/60")}><td className={cn(td, "font-mono")}>{l.id}</td><td className={td}>{formatDateTime(l.deliverAt)}</td><td className={td}>{l.customer}</td><td className={cn(td, "text-right")}>{num(l.emptyMiles)}{l.emptyReturn ? " (returned empty)" : ""}</td><td className={td}>{l.onTime ? "Yes" : "Late"}</td></tr>)}</tbody></table>
          </div>
        ) : <Skeleton className="h-40" />}
      </div>
    </div>
  );
}

function LaneTable({ lanes }: { lanes: LaneView[] }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "emptyMiles", dir: -1 });
  const [q, setQ] = useState("");
  const [hub, setHub] = useState("");
  const [under, setUnder] = useState(false);
  const [open, setOpen] = useState<LaneView | null>(null);
  const rows = useMemo(() => lanes.filter((l) => (!q || l.lane.toLowerCase().includes(q.toLowerCase())) && (!hub || l.originHubId === hub) && (!under || l.underpriced))
    .sort((a, b) => (sort.key === "lane" ? a.lane.localeCompare(b.lane) : a[sort.key] - b[sort.key]) * sort.dir), [lanes, q, hub, under, sort]);
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative"><Search aria-hidden className="absolute top-2 left-2 h-4 w-4 text-muted" /><input aria-label="Filter lanes" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter lanes" className="h-8 w-52 rounded-md border border-line-strong bg-panel pr-2 pl-8 text-sm" /></div>
        <select aria-label="Origin hub" value={hub} onChange={(e) => setHub(e.target.value)} className="h-8 rounded-md border border-line-strong bg-panel px-2 text-sm"><option value="">All origin hubs</option>{config.hubs.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select>
        <label className="flex items-center gap-1.5 text-sm text-ink-2"><input type="checkbox" data-testid="lanes-underpriced" checked={under} onChange={(e) => setUnder(e.target.checked)} />Premium lanes under market only</label>
        <span className="ml-auto text-xs text-muted">{rows.length} of {lanes.length} lanes</span>
      </div>
      <Card className="overflow-hidden">
        <div className="max-h-[440px] overflow-auto">
          <table data-testid="lane-table" className="w-full text-[13px]">
            <thead className="sticky top-0 z-10 bg-panel-2">
              <tr>{COLS.map((c) => (
                <th key={c.key} className={cn(th, c.right && "text-right")} aria-sort={sort.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
                  <button type="button" onClick={() => setSort({ key: c.key, dir: sort.key === c.key ? (sort.dir === 1 ? -1 : 1) : c.key === "lane" ? 1 : -1 })} className={cn("inline-flex items-center gap-1 hover:text-ink", sort.key === c.key && "text-ink")}>{c.label}<ArrowDownUp aria-hidden className="h-3 w-3" /></button>
                </th>))}<th className={th}></th></tr>
            </thead>
            <tbody>
              {rows.map((l) => (
                <tr key={l.laneId} tabIndex={0} onClick={() => setOpen(l)} onKeyDown={(e) => { if (e.key === "Enter") setOpen(l); }} className="cursor-pointer border-t border-line hover:bg-panel-2">
                  {COLS.map((c) => <td key={c.key} className={cn(td, c.right && "text-right", c.key === "lane" && "font-medium text-ink")}>{c.fmt(l)}</td>)}
                  <td className={td}>{l.underpriced ? <Tag className="border-warn/30 bg-warn-soft text-warn">Under market</Tag> : kpiStatus("deadhead", l.deadhead) === "off_target" ? <Tag className="border-bad/30 bg-bad-soft text-bad">High deadhead</Tag> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <LaneDrawer lane={open} onClose={() => setOpen(null)} />
    </>
  );
}

const STATUS_LABEL: Record<string, string> = { loaded: "Loaded", empty: "Running empty", at_hub: "At hub", in_shop: "In shop" };
function FleetTable({ initialUnit }: { initialUnit: string }) {
  const { data } = useData("fleet", loadFleet);
  const [q, setQ] = useState(initialUnit);
  const rows = (data ?? []).filter((r) => !q || r.unit.includes(q.trim()));
  return (
    <>
      <div className="mb-3 flex items-center gap-2">
        <div className="relative"><Search aria-hidden className="absolute top-2 left-2 h-4 w-4 text-muted" /><input data-testid="fleet-search" aria-label="Search by unit number" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Unit number, e.g. 4417" inputMode="numeric" className="h-8 w-56 rounded-md border border-line-strong bg-panel pr-2 pl-8 text-sm" /></div>
        <span className="ml-auto text-xs text-muted">{data ? `${rows.length} of ${data.length} trucks` : ""}</span>
      </div>
      {data ? (
        <Card className="overflow-hidden">
          <div className="max-h-[420px] overflow-auto">
            <table data-testid="fleet-table" className="w-full text-[13px]">
              <thead className="sticky top-0 bg-panel-2"><tr>{["Unit", "Driver", "Status", "Last known location", "Current load", "ETA", "Hours left"].map((h, i) => <th key={h} className={cn(th, i === 6 && "text-right")}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.slice(0, 80).map((r) => (
                  <tr key={r.unit} className="border-t border-line">
                    <td className={cn(td, "font-mono font-semibold text-ink")}>{r.unit}</td><td className={td}>{r.driver}</td><td className={td}>{STATUS_LABEL[r.status]}</td><td className={td}>{r.location}</td>
                    <td className={td}>{r.load ? <><span className="font-mono">{r.load.id}</span> · {r.load.lane}</> : <span className="text-muted">None</span>}</td>
                    <td className={td}>{r.load ? formatTime(r.load.eta) : ""}</td><td className={cn(td, "text-right")}>{r.hoursRemaining.toFixed(1)}</td>
                  </tr>
                ))}
                {!rows.length && <tr><td colSpan={7} className="px-3 py-6 text-center text-sm text-muted">No unit matches that number.</td></tr>}
              </tbody>
            </table>
          </div>
          {rows.length > 80 && <div className="border-t border-line px-3 py-2 text-xs text-muted">Showing 80 of {rows.length}. Search by unit number to narrow.</div>}
        </Card>
      ) : <Skeleton className="h-72" />}
    </>
  );
}

function AgentCard({ a, onOpen }: { a: AgentConfig; onOpen: () => void }) {
  const last = useLastRun(a.id);
  return (
    <button type="button" onClick={onOpen} data-testid={`agent-${a.id}`} className="rounded-xl border border-line bg-panel p-3.5 text-left hover:border-accent">
      <div className="flex items-center gap-2"><Bot aria-hidden className="h-4 w-4 text-accent" /><span className="text-sm font-semibold text-ink">{a.name}</span></div>
      <p className="mt-1 line-clamp-2 text-xs text-ink-2">{a.watches}</p>
      <div className="mt-2 flex items-center justify-between text-[11px] text-muted"><span>{last ? `Last run ${formatTime(last)}` : a.cadence}</span><span className="inline-flex items-center gap-1 font-semibold text-good">● Running</span></div>
    </button>
  );
}

type TabId = "deadhead" | "workforce" | "cost" | "ontime";
export function OperationsPage() {
  const sp = useSearchParams();
  const router = useRouter();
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
  return (
    <Page title="Operations Director" sub="What a VP of Operations would live in. Same numbers as the CEO Brief, with more depth.">
      <Card className="mb-5 p-5" data-testid="ops-summary">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-accent uppercase"><Bot aria-hidden className="h-4 w-4" />Status from the Operations Director agent</div>
          <div className="flex items-center gap-2"><StatusBadge status={health} label={health === "off_target" ? "Needs attention" : health === "watch" ? "Watch" : "Healthy"} /><span className="text-xs text-muted">{ex.length} open exceptions</span></div>
        </div>
        {data && dh && worst && shortHub ? (
          <p className="mt-2.5 max-w-4xl text-[15px] leading-relaxed text-ink">
            Deadhead is {pct(dh.fleet)} against a {pct(k.deadhead.target)} target, and {worst.hub} at {pct(worst.deadhead)} explains the gap. {shortHub.hub} projects to {pct(shortHub.pct)} of demand next week, under the {k.workforce105.target}% target. On-time delivery is {pct(data.onTime.fleet)}. {opsPending} request{opsPending === 1 ? "" : "s"} from my agents {opsPending === 1 ? "is" : "are"} waiting in approvals.
          </p>
        ) : <div className="mt-3 space-y-2"><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-9/12" /></div>}
      </Card>

      <section id="kpis" aria-label="KPIs" className="mb-6 scroll-mt-4">
        <Card data-demo="ops-kpis" className="p-5">
          <div className="mb-4"><SegTabs label="KPI" value={tab} onChange={(v) => router.replace(`/directors/operations?tab=${v}#kpis`, { scroll: false })}
            tabs={[{ id: "deadhead", label: "Deadhead" }, { id: "workforce", label: "Workforce 105" }, { id: "cost", label: "Cost per mile" }, { id: "ontime", label: "On-time" }]} /></div>
          {data ? (tab === "deadhead" ? <DeadheadTab d={data} /> : tab === "workforce" ? <WorkforceTab d={data} /> : tab === "cost" ? <CostTab d={data} /> : <OnTimeTab d={data} />) : <Skeleton className="h-80" />}
        </Card>
      </section>

      <section id="lanes" className="mb-6 scroll-mt-4">
        <SectionTitle title="Lanes" sub="Last 7 days. Click a column to sort, a row for detail." />
        {data ? <LaneTable lanes={data.lanes} /> : <Skeleton className="h-80" />}
      </section>

      <section className="mb-6">
        <SectionTitle title="Exceptions for Operations" />
        <Card><ul className="divide-y divide-line">{ex.map((e) => <ExceptionRow key={e.id} e={e} showDirector={false} />)}{brain.ready && !ex.length && <li className="p-4 text-sm text-muted">Nothing flagged.</li>}</ul></Card>
      </section>

      <section className="mb-6">
        <SectionTitle title="Agents" sub="Click an agent to see what it watches and what it found." />
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{director.agents.map((a) => <AgentCard key={a.id} a={a} onOpen={() => setAgent(a.id)} />)}</div>
      </section>

      <section id="fleet" className="mb-10 scroll-mt-4">
        <SectionTitle title="Fleet snapshot" sub={`Where every truck is as of ${formatTime(config.clock.now)}. Search by unit number.`} />
        <FleetTable initialUnit={sp.get("unit") ?? ""} />
      </section>
      <AgentPanel agentId={agent} onClose={() => setAgent(null)} />
    </Page>
  );
}
