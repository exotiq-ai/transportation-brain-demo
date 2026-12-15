import { deadheadPct, onTimePct, sum } from "@/lib/kpi";
import { annualizedLinehaul, fourWeekPeriods } from "@/lib/kpi/linehaul";
import { costBreakdown } from "@/lib/kpi/derive";
import { dayLabel, weekOfDay, weekRange } from "@/lib/time";
import type { CostRow, LaneSummaryRow, LoadRow } from "@/lib/tools/catalog";

interface Totals {
  loads: number;
  onTime: number;
  revenue: number;
  cost: number;
  emptyMiles: number;
  loadedMiles: number;
  emptyCost: number;
}

const empty = (): Totals => ({ loads: 0, onTime: 0, revenue: 0, cost: 0, emptyMiles: 0, loadedMiles: 0, emptyCost: 0 });
const ratio = (a: number, b: number) => b ? 100 * a / b : 0;
function statement(t: Totals) {
  const contribution = t.revenue - t.cost;
  return {
    ...t, contribution, margin: ratio(contribution, t.revenue), operatingRatio: ratio(t.cost, t.revenue),
    service: onTimePct(t.onTime, t.loads), deadhead: deadheadPct(t.loadedMiles, t.emptyMiles),
  };
}

function period(weeks: Totals[]) {
  const combined = empty();
  for (const key of Object.keys(combined) as (keyof Totals)[]) combined[key] = sum(weeks, w => w[key]);
  return statement(combined);
}

/** Linehaul only. The cost of repositioning is a subset of ledger cost. */
export function businessView(summary: LaneSummaryRow[], ledger: CostRow[], loads: LoadRow[]) {
  const byDay = new Map(ledger.map(r => [r.day, costBreakdown([r]).cpm]));
  const rates = new Map(summary.map(s => [`${s.week}:${s.laneId}`, s.contractRatePerMile]));
  const weeks = Array.from({ length: 12 }, (_, index) => {
    const week = 11 - index;
    const rows = summary.filter(r => r.week === week);
    const costs = costBreakdown(ledger.filter(r => weekOfDay(r.day) === week));
    const emptyMiles = sum(rows, r => r.emptyMiles);
    const loadedMiles = sum(rows, r => r.loadedMiles);
    if (emptyMiles + loadedMiles !== costs.miles) throw new Error("Dispatch mileage does not match the operating ledger.");
    return {
      week, label: dayLabel(weekRange(week).toDay),
      ...statement({
        revenue: sum(rows, r => r.contractRatePerMile * r.loadedMiles), cost: costs.total,
        loads: sum(rows, r => r.delivered), onTime: sum(rows, r => r.onTime),
        loadedMiles, emptyMiles, emptyCost: costs.cpm * emptyMiles,
      }),
    };
  });
  const groups = new Map<string, {
    id: string; name: string; tier: string; totals: Totals; weekly: Totals[]; lanes: Map<string, Totals>;
  }>();
  for (const load of loads) {
    const week = weekOfDay(load.day);
    if (week < 0 || week > 3 || load.status !== "delivered") continue;
    const price = rates.get(`${week}:${load.laneId}`);
    const cpm = byDay.get(load.day);
    if (price === undefined || cpm === undefined) throw new Error("Missing rate or cost for a delivered load.");
    if (!groups.has(load.customerId)) {
      groups.set(load.customerId, { id: load.customerId, name: load.customer, tier: load.customerTier,
        totals: empty(), weekly: Array.from({ length: 4 }, empty), lanes: new Map() });
    }
    const group = groups.get(load.customerId)!;
    if (!group.lanes.has(load.lane)) group.lanes.set(load.lane, empty());
    for (const row of [group.totals, group.weekly[3 - week], group.lanes.get(load.lane)!]) {
      row.loads++;
      row.onTime += Number(load.onTime);
      row.loadedMiles += load.loadedMiles;
      row.emptyMiles += load.emptyMiles;
      // The load-level revenue field is rounded to whole dollars. Use the actual contract rate.
      row.revenue += load.loadedMiles * price;
      row.cost += (load.loadedMiles + load.emptyMiles) * cpm;
      row.emptyCost += load.emptyMiles * cpm;
    }
  }
  // For the detailed window, use exact daily allocation in weekly rollups too.
  for (let index = 0; index < 4; index++) {
    weeks[index + 8].emptyCost = sum([...groups.values()], g => g.weekly[index].emptyCost);
  }
  const current = period(weeks.slice(-4));
  const prior = period(weeks.slice(-8, -4));
  const customers = Array.from(groups.values(), g => ({
    id: g.id, name: g.name, tier: g.tier, ...statement(g.totals),
    share: ratio(g.totals.revenue, current.revenue),
    weekly: g.weekly.map((w, i) => ({ ...statement(w), label: weeks[i + 8].label })),
    lanes: Array.from(g.lanes, ([lane, values]) => ({ lane, ...statement(values) })).sort((a, b) => b.revenue - a.revenue),
  })).sort((a, b) => b.revenue - a.revenue);
  if (current.loads !== sum(customers, c => c.loads) || Math.abs(current.revenue - sum(customers, c => c.revenue)) > .01 ||
    Math.abs(current.cost - sum(customers, c => c.cost)) > .01) throw new Error("Customer totals do not reconcile to fleet revenue and costs.");
  const last = weeks[11];
  const previous = weeks[10];
  return {
    annualFleetRevenue: annualizedLinehaul(current.revenue),
    annualFleetLoads: current.loads * fourWeekPeriods,
    weeks, customers, current, prior, last, topShare: sum(customers.slice(0, 3), c => c.share),
    deltas: {
      sales: ratio(last.revenue - previous.revenue, previous.revenue),
      trend: ratio(current.revenue - prior.revenue, prior.revenue),
      contribution: current.contribution - prior.contribution,
      operatingRatio: current.operatingRatio - prior.operatingRatio,
    },
    recentCost: costBreakdown(ledger.filter(d => weekOfDay(d.day) < 4)),
    otherShare: sum(customers.slice(3), c => c.share),
    largestEmpty: [...customers].sort((a, b) => b.emptyCost - a.emptyCost)[0],
  };
}
export type BusinessView = ReturnType<typeof businessView>;
export type Account = BusinessView["customers"][number];
