// KPI definitions. Pure functions. This file is the seed of the real metric layer:
// every dashboard, agent answer, and brief sentence must compute through these.
import { config } from "@/lib/config";

export type KpiStatus = "on_target" | "watch" | "off_target";
export type KpiKind = "deadhead" | "costPerMile" | "workforce105" | "rateIndex" | "onTime";

const safeDiv = (a: number, b: number) => (b > 0 ? a / b : 0);

/** Deadhead % = empty miles / (loaded miles + empty miles). */
export function deadheadPct(loadedMiles: number, emptyMiles: number): number {
  return safeDiv(emptyMiles, loadedMiles + emptyMiles) * 100;
}

/** Cost per mile = total operating cost / total miles. */
export function costPerMile(totalCost: number, totalMiles: number): number {
  return safeDiv(totalCost, totalMiles);
}

/** Workforce 105 = available driver capacity (loads) / contracted demand (loads) x 100. */
export function workforce105(capacityLoads: number, demandLoads: number): number {
  return safeDiv(capacityLoads, demandLoads) * 100;
}

/** Rate index = contract rate per mile / market rate per mile x 100. */
export function rateIndex(contractRatePerMile: number, marketRatePerMile: number): number {
  return safeDiv(contractRatePerMile, marketRatePerMile) * 100;
}

/** On-time % = loads delivered on time / loads delivered. */
export function onTimePct(onTimeLoads: number, deliveredLoads: number): number {
  return safeDiv(onTimeLoads, deliveredLoads) * 100;
}

/** Fleet rate index: each lane's rates weighted by its loaded miles. */
export function weightedRateIndex(
  rows: { loadedMiles: number; contractRatePerMile: number; marketRatePerMile: number }[],
): number {
  let contract = 0;
  let market = 0;
  for (const r of rows) {
    contract += r.contractRatePerMile * r.loadedMiles;
    market += r.marketRatePerMile * r.loadedMiles;
  }
  return rateIndex(contract, market);
}

/** Cost of empty miles at the baseline cost per mile. */
export function emptyMileCost(emptyMiles: number, perMile = config.kpis.costPerMile.baseline): number {
  return emptyMiles * perMile;
}

/** Yearly revenue gained by moving a lane's contract rate up to the market rate. */
export function repricingValuePerYear(
  contractRatePerMile: number,
  marketRatePerMile: number,
  loadedMilesPerWeek: number,
): number {
  return Math.max(0, marketRatePerMile - contractRatePerMile) * loadedMilesPerWeek * 52;
}

/** A lane is "premium but underpriced" when service is excellent and the rate is well under market. */
export function isUnderpricedPremium(onTime: number, index: number): boolean {
  return onTime > config.kpis.premiumLane.minOnTime && index < config.kpis.premiumLane.maxRateIndex;
}

export function kpiStatus(kind: KpiKind, value: number): KpiStatus {
  const k = config.kpis;
  // Compare at display precision so a tile never reads "5.0%" and "off target" at once.
  const r1 = Math.round(value * 10) / 10;
  const r2 = Math.round(value * 100) / 100;
  switch (kind) {
    case "deadhead":
      return r1 <= k.deadhead.target ? "on_target" : r1 <= k.deadhead.watch ? "watch" : "off_target";
    case "costPerMile":
      return r2 <= k.costPerMile.baseline ? "on_target" : r2 <= k.costPerMile.watch ? "watch" : "off_target";
    case "workforce105":
      return r1 >= k.workforce105.target ? "on_target" : r1 >= k.workforce105.watch ? "watch" : "off_target";
    case "rateIndex":
      return r1 >= k.rateIndex.target ? "on_target" : r1 >= k.rateIndex.watch ? "watch" : "off_target";
    case "onTime":
      return r1 >= k.onTime.target ? "on_target" : r1 >= k.onTime.watch ? "watch" : "off_target";
  }
}

export const sum = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((a, r) => a + f(r), 0);
