// Four trailing weeks of delivered freight, annualized at the same weekly mix.
import { config } from "@/lib/config";
import { deadheadPct, onTimePct, sum } from "@/lib/kpi";
import { annualizedLinehaul, fourWeekPeriods } from "@/lib/kpi/linehaul";
import { costBreakdown, laneViews, type LaneView } from "@/lib/kpi/derive";
import type { CostRow, LaneSummaryRow, LoadRow, MarketRateRow } from "@/lib/tools/catalog";

export interface PricingLane extends LaneView {
  annualMiles: number;
  annualRevenue: number;
  annualProfit: number;
  margin: number;
  breakEvenRate: number;
  annualCost: number;
  loads4wk: number;
  emptyPct4wk: number;
  marketHistory: number[];
}
export interface PricingBook {
  lanes: PricingLane[];
  portfolio: PricingLane[];
  cpm: number;
  annualFleetRevenue: number;
  marketGap: number;
}

export function pricingBook(rows: LaneSummaryRow[], rates: MarketRateRow[], ledger: CostRow[]): PricingBook {
  const { cpm } = costBreakdown(ledger);
  const views = laneViews(rows.filter((r) => r.week === 0), rows, rates);
  const portfolio = views.map((v) => {
    const recent = rows.filter((r) => r.laneId === v.laneId);
    const loaded = sum(recent, (r) => r.loadedMiles);
    const empty = sum(recent, (r) => r.emptyMiles);
    const annualRevenue = annualizedLinehaul(sum(recent, r => r.loadedMiles * r.contractRatePerMile));
    const annualCost = (loaded + empty) * fourWeekPeriods * cpm;
    const annualProfit = annualRevenue - annualCost;
    return {
      ...v, annualMiles: loaded * fourWeekPeriods, annualRevenue, annualCost, annualProfit,
      margin: ratio(annualProfit, annualRevenue), breakEvenRate: loaded ? annualCost / (loaded * fourWeekPeriods) : 0,
      loads4wk: sum(recent, (r) => r.loads), emptyPct4wk: deadheadPct(loaded, empty),
      marketHistory: [...(rates.find((r) => r.laneId === v.laneId)?.history ?? [])].reverse(),
    };
  });
  const lanes = portfolio.filter((v) => v.underpriced).sort((a, b) => b.annualValue - a.annualValue);
  return {
    portfolio, lanes, cpm, annualFleetRevenue: annualizedLinehaul(sum(rows, (r) => r.contractRatePerMile * r.loadedMiles)),
    marketGap: sum(lanes, (l) => l.annualValue),
  };
}

export interface PricingTerms {
  marketPct: number;
  retainedPct: number;
}

const ratio = (n: number, d: number) => d > 0 ? n / d * 100 : 0;

// The quoted rate must agree exactly with the cents shown in the approval.
// In contrast, marketGap above uses unrounded DAT prices, just like the brief.
export function priceScenario(book: PricingBook, selected: string[], terms: PricingTerms) {
  const quotes = book.lanes.map((lane) => {
    const proposedRate = Math.round(lane.marketRate * terms.marketPct) / 100;
    const baseline = lane.annualRevenue;
    const full = lane.annualMiles * proposedRate;
    const projected = full * terms.retainedPct / 100;
    return {
      ...lane, proposedRate, baseline, full, projected, delta: projected - baseline,
      oldMargin: lane.margin,
      newMargin: ratio(projected - lane.annualCost, projected),
    };
  });
  const included = quotes.filter((q) => selected.includes(q.laneId));
  const baseline = sum(included, (q) => q.baseline);
  const full = sum(included, (q) => q.full);
  const projected = sum(included, (q) => q.projected);
  // Hold all mileage costs fixed as a downside test. No backfill or savings assumed.
  const cost = sum(included, (q) => q.annualCost);
  const delta = projected - baseline;
  const remaining = book.portfolio.filter((l) => !selected.includes(l.laneId));
  const remainingMiles = sum(remaining, (l) => l.annualMiles);
  const target = config.kpis.revenueLift;
  const gaps = [target.min, target.max].map((goal) => {
    const shortfall = Math.max(0, book.annualFleetRevenue * goal / 100 - delta);
    return { goal, shortfall, perMile: remainingMiles > 0 ? shortfall / remainingMiles : undefined };
  });
  return {
    quotes, included, baseline, projected, delta, cost, gaps, remainingLanes: remaining.length,
    annualFleetRevenue: book.annualFleetRevenue,
    projectedFleetRevenue: book.annualFleetRevenue + delta,
    oldMargin: ratio(baseline - cost, baseline), newMargin: ratio(projected - cost, projected),
    laneLift: ratio(delta, baseline), fleetLift: ratio(delta, book.annualFleetRevenue),
    breakEven: ratio(baseline, full),
    sensitivity: Array.from({ length: 21 }, (_, i) => ({
      retention: 80 + i, delta: full * (80 + i) / 100 - baseline,
    })),
  };
}
export type PriceScenario = ReturnType<typeof priceScenario>;
export type LaneQuote = PriceScenario["quotes"][number];

export function customerMix(loads: LoadRow[]) {
  const groups = new Map<string, LoadRow[]>();
  for (const load of loads) {
    if (!groups.has(load.customerId)) groups.set(load.customerId, []);
    groups.get(load.customerId)!.push(load);
  }
  return [...groups.values()].map((group) => ({
    name: group[0].customer, count: group.length,
    onTime: onTimePct(group.filter((l) => l.onTime).length, group.length),
    share: ratio(group.length, loads.length),
  })).sort((a, b) => b.count - a.count);
}

export function portfolioSummary(lanes: PricingLane[]) {
  const revenue = sum(lanes, (l) => l.annualRevenue);
  const profit = sum(lanes, (l) => l.annualProfit);
  const losses = lanes.filter((l) => l.annualProfit < 0);
  return { revenue, profit, margin: ratio(profit, revenue), losses: losses.length, shortfall: sum(losses, (l) => -l.annualProfit) };
}
