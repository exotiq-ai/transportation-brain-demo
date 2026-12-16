// View models for the dashboards. Every number arrives through callTool and is
// computed by lib/kpi. Components import from here, never from lib/data.
import { annualizedLinehaul, quoteBasis, type QuoteBasis } from "@/lib/kpi/linehaul";
import { config } from "@/lib/config";
import { sessionNow } from "@/lib/clock";
import { pct, signed } from "@/lib/format";
import { costPerMile, kpiStatus, onTimePct, sum, weightedRateIndex, type KpiKind, type KpiStatus } from "@/lib/kpi";
import { capacityView, costBreakdown, fleetRateIndex, fleetWorkforce, hubBreakdown, laneViews, weeklySeries, type CapacityPoint, type CostBreakdown, type HubPoint, type LaneView, type WeekPoint } from "@/lib/kpi/derive";
import type { AvailabilityRow, CostRow, DemandRow, LaneSummaryRow, LoadRow, MarketRateRow, VehiclePosition } from "@/lib/tools/catalog";
import { callTool, registryRng } from "@/lib/tools/registry";
import type { Role } from "@/lib/tools/types";
import { dateStrToDay, dayLabel, dayToDateStr, monthToDate, weekRange } from "@/lib/time";

const actorFor = (role: Role) => (role === "ceo" ? config.ceoAgent.id : "operations_director");
async function read<O>(role: Role, toolId: string, input: unknown): Promise<O> {
  const r = await callTool<unknown, O>(toolId, input, { role, actor: actorFor(role), now: sessionNow(), rng: registryRng });
  if (r.data === undefined) throw new Error(r.message ?? `${toolId} returned ${r.status}`);
  return r.data;
}

export interface KpiTileData {
  id: KpiKind; label: string; display: string; target: string; delta: string; deltaGood: boolean | null;
  series: number[]; status: KpiStatus; sub?: string; href: string; period: string;
}
export interface Dashboard {
  tiles: KpiTileData[];
  weekLabel: string;
  salesPace: number | null;
  // Only a priced lane can contribute to a specific approval's value.
  quoteBasis: QuoteBasis;
  deadhead: { fleet: number; prev: number; series: (WeekPoint & { label: string })[]; hubs: HubPoint[]; worstLanes: LaneView[] };
  workforce: { points: CapacityPoint[]; fleetNext: number; weeks: { offset: number; label: string }[] };
  cost: { mtd: CostBreakdown; last: CostBreakdown; mtdLabel: string; lastLabel: string };
  onTime: { fleet: number; hubs: HubPoint[] };
  lanes: LaneView[];
  rateIndex: number;
}

export async function loadDashboard(role: Role): Promise<Dashboard> {
  const from = dayToDateStr(-84);
  const to = dayToDateStr(-1);
  const [lane, avail, demand, market, ledger] = await Promise.all([
    read<{ rows: LaneSummaryRow[] }>(role, "mcleod.getLaneSummary", { from, to, bucket: "week" }),
    read<{ weeks: AvailabilityRow[] }>(role, "mcleod.getDriverAvailability", { fromWeek: -6, toWeek: 4 }),
    read<{ weeks: DemandRow[] }>(role, "mcleod.getDemandForecast", { fromWeek: -6, toWeek: 4 }),
    read<{ rates: MarketRateRow[] }>(role, "dat.getMarketRates", { weeks: 12 }),
    read<{ rows: CostRow[] }>(role, "onprem_sql.getCostLedger", { from, to }),
  ]);
  const k = config.kpis;
  const rows = lane.rows;
  const series = weeklySeries(rows);
  const now = series[series.length - 1];
  const prev = series[series.length - 2];
  const thisWeek = rows.filter((r) => r.week === 0);
  const hubs = hubBreakdown(thisWeek);
  const lanes = laneViews(thisWeek, rows.filter((r) => (r.week ?? 0) < 4), market.rates);

  const cap = capacityView(avail.weeks, demand.weeks);
  const wfSeries = [-6, -5, -4, -3, -2, -1, 0, 1].map((o) => fleetWorkforce(cap, o));
  const nextWeek = cap.filter((c) => c.weekOffset === 1);
  const lowest = [...nextWeek].sort((a, b) => a.pct - b.pct)[0];

  // Rate index per week uses that week's miles and that week's market benchmark.
  const hist = new Map(market.rates.map((m) => [m.laneId, m.history]));
  const riSeries = series.map((w) => weightedRateIndex(rows.filter((r) => r.week === w.week).map((r) => ({
    loadedMiles: r.loadedMiles, contractRatePerMile: r.contractRatePerMile, marketRatePerMile: hist.get(r.laneId)?.[w.week] ?? r.contractRatePerMile,
  }))));
  const ri = fleetRateIndex(lanes);

  const { mtd, lastMonth } = monthToDate();
  const inDays = (r: CostRow, a: { fromDay: number; toDay: number }) => r.day >= a.fromDay && r.day <= a.toDay;
  const cur = costBreakdown(ledger.rows.filter((r) => inDays(r, mtd)));
  const last = costBreakdown(ledger.rows.filter((r) => inDays(r, lastMonth)));
  const weeklyCpm = series.map((w) => {
    const wk = ledger.rows.filter((r) => inDays(r, weekRange(w.week)));
    return costPerMile(sum(wk, (r) => r.fuel + r.driverPay + r.maintenance + r.tolls + r.other), sum(wk, (r) => r.miles));
  });
  const cpmNow = weeklyCpm[weeklyCpm.length - 1];
  const cpmPrev = weeklyCpm[weeklyCpm.length - 2];
  const last8 = <T,>(a: T[]) => a.slice(-8);
  const r0 = weekRange(0);
  const weekLabel = `${dayLabel(r0.fromDay)} to ${dayLabel(r0.toDay)}`;
  const worstHub = [...hubs].sort((a, b) => b.deadhead - a.deadhead)[0];

  const tiles: KpiTileData[] = [
    { id: "deadhead", label: "Deadhead", display: pct(now.deadhead), target: `Target ${pct(k.deadhead.target)}`, delta: `${signed(now.deadhead - prev.deadhead, 1, " pts")} vs. last week`,
      deltaGood: now.deadhead <= prev.deadhead, series: last8(series.map((s) => s.deadhead)), status: kpiStatus("deadhead", now.deadhead), sub: `${worstHub.hub} ${pct(worstHub.deadhead)}`, href: "/directors/operations?tab=deadhead#kpis", period: "Last 7 days" },
    { id: "costPerMile", label: "Cost per mile", display: `$${cur.cpm.toFixed(2)}`, target: `Baseline $${k.costPerMile.baseline.toFixed(2)}`, delta: Math.abs(cpmNow - cpmPrev) < 0.005 ? "Flat vs. last week" : `${cpmNow - cpmPrev >= 0 ? "+" : "-"}$${Math.abs(cpmNow - cpmPrev).toFixed(2)} vs. last week`,
      deltaGood: cpmNow <= cpmPrev, series: last8(weeklyCpm), status: kpiStatus("costPerMile", cur.cpm), sub: `Last month $${last.cpm.toFixed(2)}`, href: "/directors/operations?tab=cost#kpis", period: "Month to date" },
    { id: "workforce105", label: "Workforce 105", display: pct(wfSeries[7]), target: `Target ${k.workforce105.target}%`, delta: `${signed(wfSeries[7] - wfSeries[6], 1, " pts")} vs. this week`,
      deltaGood: wfSeries[7] >= wfSeries[6], series: wfSeries, status: kpiStatus("workforce105", wfSeries[7]), sub: lowest ? `Lowest: ${lowest.hub} ${pct(lowest.pct)}` : undefined, href: "/directors/operations?tab=workforce#kpis", period: "Next week" },
    { id: "rateIndex", label: "Rate index", display: ri.toFixed(1), target: `Target ${k.rateIndex.target}+`, delta: `${signed(ri - riSeries[riSeries.length - 2], 1, " pts")} vs. last week`,
      deltaGood: ri >= riSeries[riSeries.length - 2], series: last8(riSeries), status: kpiStatus("rateIndex", ri), sub: `${lanes.filter((l) => l.underpriced).length} premium lanes under market`, href: role === "ceo" ? "/directors/pricing" : "/directors/operations#lanes", period: "Fleet vs. market" },
    { id: "onTime", label: "On-time delivery", display: pct(now.onTime), target: `Target ${pct(k.onTime.target)}`, delta: `${signed(now.onTime - prev.onTime, 1, " pts")} vs. last week`,
      deltaGood: now.onTime >= prev.onTime, series: last8(series.map((s) => s.onTime)), status: kpiStatus("onTime", now.onTime), href: "/directors/operations?tab=ontime#kpis", period: "Last 7 days" },
  ];

  return {
    tiles, weekLabel,
    deadhead: {
      fleet: now.deadhead, prev: prev.deadhead, hubs,
      series: series.map((s) => ({ ...s, label: dayLabel(weekRange(s.week).toDay) })),
      worstLanes: [...lanes].sort((a, b) => b.emptyMiles - a.emptyMiles).slice(0, 10),
    },
    workforce: {
      points: cap.filter((c) => c.weekOffset >= 1), fleetNext: wfSeries[7],
      weeks: [1, 2, 3, 4].map((offset) => ({ offset, label: `Week of ${dayLabel(dateStrToDay(cap.find((c) => c.weekOffset === offset)?.weekStart ?? dayToDateStr(0)))}` })),
    },
    cost: { mtd: cur, last, mtdLabel: `${dayLabel(mtd.fromDay)} to ${dayLabel(mtd.toDay)}`, lastLabel: `${dayLabel(lastMonth.fromDay)} to ${dayLabel(lastMonth.toDay)}` },
    onTime: { fleet: now.onTime, hubs },
    lanes, rateIndex: ri,
    quoteBasis: role === "ceo" ? quoteBasis(rows.filter(r => r.week !== undefined && r.week < 4)) : {},
    salesPace: role === "ceo" ? annualizedLinehaul(sum(rows.filter(r => r.week !== undefined && r.week < 4), r => r.revenue)) : null,
  };
}

export interface TierPoint { tier: string; loads: number; onTime: number }
export async function loadOnTimeByTier(role: Role): Promise<TierPoint[]> {
  const { loads } = await read<{ loads: LoadRow[] }>(role, "mcleod.getLoads", { from: dayToDateStr(-7), to: dayToDateStr(-1) });
  return (["premium", "standard"] as const).map((tier) => {
    const l = loads.filter((x) => x.customerTier === tier);
    return { tier: tier === "premium" ? "Premium customers" : "Standard customers", loads: l.length, onTime: onTimePct(l.filter((x) => x.onTime).length, l.length) };
  });
}

export interface FleetRow extends VehiclePosition { load?: { id: string; lane: string; customer: string; eta: string } }
export async function loadFleet(role: Role): Promise<FleetRow[]> {
  const [pos, loads] = await Promise.all([
    read<{ vehicles: VehiclePosition[] }>(role, "samsara.getVehicleLocations", {}),
    read<{ loads: LoadRow[] }>(role, "mcleod.getLoads", { status: "in_transit" }),
  ]);
  const byId = new Map(loads.loads.map((l) => [l.id, l]));
  return pos.vehicles.map((v) => {
    const l = v.currentLoadId ? byId.get(v.currentLoadId) : undefined;
    return { ...v, load: l ? { id: l.id, lane: l.lane, customer: l.customer, eta: l.deliverAt } : undefined };
  });
}

export interface LaneDetail { loads: LoadRow[] }
export async function loadLaneDetail(role: Role, laneId: string): Promise<LaneDetail> {
  const { loads } = await read<{ loads: LoadRow[] }>(role, "mcleod.getLoads", { from: dayToDateStr(-7), to: dayToDateStr(-1), laneIds: [laneId] });
  return { loads };
}
