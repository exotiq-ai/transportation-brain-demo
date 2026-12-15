// Pure roll-ups built on the KPI functions. Dashboards and agent answers both use these,
// which is why the same number shows up everywhere.
import { config } from "@/lib/config";
import { costPerMile, deadheadPct, isUnderpricedPremium, kpiStatus, onTimePct, rateIndex, repricingValuePerYear, sum, weightedRateIndex, workforce105, type KpiStatus } from "@/lib/kpi";
import type { AvailabilityRow, CostRow, DemandRow, LaneSummaryRow, MarketRateRow } from "@/lib/tools/catalog";

export interface WeekPoint { week: number; loads: number; loadedMiles: number; emptyMiles: number; deadhead: number; onTime: number }
export function weeklySeries(rows: LaneSummaryRow[]): WeekPoint[] {
  const weeks = [...new Set(rows.map((r) => r.week ?? 0))].sort((a, b) => b - a); // oldest first
  return weeks.map((week) => {
    const w = rows.filter((r) => (r.week ?? 0) === week);
    const loaded = sum(w, (r) => r.loadedMiles);
    const empty = sum(w, (r) => r.emptyMiles);
    return { week, loads: sum(w, (r) => r.loads), loadedMiles: loaded, emptyMiles: empty, deadhead: deadheadPct(loaded, empty), onTime: onTimePct(sum(w, (r) => r.onTime), sum(w, (r) => r.delivered)) };
  });
}

export interface HubPoint { hubId: string; hub: string; loads: number; loadedMiles: number; emptyMiles: number; deadhead: number; onTime: number }
export function hubBreakdown(rows: LaneSummaryRow[]): HubPoint[] {
  return config.hubs.map((h) => {
    const w = rows.filter((r) => r.originHubId === h.id);
    const loaded = sum(w, (r) => r.loadedMiles);
    const empty = sum(w, (r) => r.emptyMiles);
    return { hubId: h.id, hub: h.name, loads: sum(w, (r) => r.loads), loadedMiles: loaded, emptyMiles: empty, deadhead: deadheadPct(loaded, empty), onTime: onTimePct(sum(w, (r) => r.onTime), sum(w, (r) => r.delivered)) };
  });
}

export interface LaneView {
  laneId: string; lane: string; originHubId: string; originHub: string; destination: string; crossBorder: boolean;
  loads: number; loadedMiles: number; emptyMiles: number; deadhead: number; revenuePerMile: number; marketRate: number;
  rateIndex: number; onTime: number; onTime4wk: number; underpriced: boolean; annualValue: number; practicalMiles: number;
}
/** thisWeek: one row per lane for the current week. recent: rows for the trailing four weeks (any bucketing). */
export function laneViews(thisWeek: LaneSummaryRow[], recent: LaneSummaryRow[], rates: MarketRateRow[]): LaneView[] {
  const market = new Map(rates.map((r) => [r.laneId, r.marketRatePerMile]));
  return thisWeek.map((r) => {
    const four = recent.filter((x) => x.laneId === r.laneId);
    const mkt = market.get(r.laneId) ?? r.contractRatePerMile;
    const idx = rateIndex(r.contractRatePerMile, mkt);
    const ot4 = onTimePct(sum(four, (x) => x.onTime), sum(four, (x) => x.delivered));
    const weeklyMiles = four.length ? sum(four, (x) => x.loadedMiles) / Math.max(1, new Set(four.map((x) => x.week ?? 0)).size) : r.loadedMiles;
    return {
      laneId: r.laneId, lane: r.lane, originHubId: r.originHubId, originHub: r.originHub, destination: r.destination, crossBorder: r.crossBorder,
      loads: r.loads, loadedMiles: r.loadedMiles, emptyMiles: r.emptyMiles, deadhead: deadheadPct(r.loadedMiles, r.emptyMiles),
      revenuePerMile: r.contractRatePerMile, marketRate: mkt, rateIndex: idx, onTime: onTimePct(r.onTime, r.delivered), onTime4wk: ot4,
      underpriced: isUnderpricedPremium(ot4, idx), annualValue: repricingValuePerYear(r.contractRatePerMile, mkt, weeklyMiles), practicalMiles: r.practicalMiles,
    };
  });
}
export const fleetRateIndex = (lanes: LaneView[]) =>
  weightedRateIndex(lanes.map((l) => ({ loadedMiles: l.loadedMiles, contractRatePerMile: l.revenuePerMile, marketRatePerMile: l.marketRate })));

export interface CapacityPoint extends AvailabilityRow { demandLoads: number; pct: number; status: KpiStatus; gapLoads: number }
export function capacityView(avail: AvailabilityRow[], demand: DemandRow[]): CapacityPoint[] {
  const d = new Map(demand.map((x) => [`${x.hubId}|${x.weekOffset}`, x.demandLoads]));
  return avail.map((a) => {
    const dem = d.get(`${a.hubId}|${a.weekOffset}`) ?? 0;
    const pct = workforce105(a.capacityLoads, dem);
    return { ...a, demandLoads: dem, pct, status: kpiStatus("workforce105", pct), gapLoads: Math.max(0, Math.ceil((config.kpis.workforce105.target / 100) * dem - a.capacityLoads)) };
  });
}
export function fleetWorkforce(points: CapacityPoint[], weekOffset: number): number {
  const w = points.filter((p) => p.weekOffset === weekOffset);
  return workforce105(sum(w, (p) => p.capacityLoads), sum(w, (p) => p.demandLoads));
}

export const COST_CATEGORIES = ["fuel", "driverPay", "maintenance", "tolls", "other"] as const;
export type CostCategory = (typeof COST_CATEGORIES)[number];
export const COST_LABELS: Record<CostCategory, string> = { fuel: "Fuel", driverPay: "Driver pay", maintenance: "Maintenance", tolls: "Tolls", other: "Other" };
export interface CostBreakdown { miles: number; total: number; cpm: number; perMile: Record<CostCategory, number> }
export function costBreakdown(rows: CostRow[]): CostBreakdown {
  const miles = sum(rows, (r) => r.miles);
  const perMile = {} as Record<CostCategory, number>;
  let total = 0;
  for (const c of COST_CATEGORIES) {
    const amount = sum(rows, (r) => r[c]);
    total += amount;
    perMile[c] = costPerMile(amount, miles);
  }
  return { miles, total, cpm: costPerMile(total, miles), perMile };
}
