import { sum } from "@/lib/kpi";
import { calendarWeekStartDay, dayIndexOf, dayStart } from "@/lib/time";
import type { LoadRow, ManifestRow, VehiclePosition } from "@/lib/tools/catalog";
import type { FuelTxn, WorkOrder } from "@/lib/types";

export interface DriverScore {
  driverId: string;
  driver: string;
  unit?: string;
  hub: string;
  score: number;
  harshEvents: number;
  idlePct: number;
}

/** Compare like with like. Scores and events are snapshots, not mileage-normalized rates. */
export function coachingView(drivers: DriverScore[], threshold: number) {
  const average = (rows: DriverScore[]) => rows.length ? sum(rows, r => r.score) / rows.length : 0;
  const candidates = drivers.filter(d => d.score < threshold)
    .sort((a, b) => a.score - b.score || b.harshEvents - a.harshEvents || b.idlePct - a.idlePct);
  const hubs = Array.from(new Set(drivers.map(d => d.hub)), hub => {
    const rows = drivers.filter(d => d.hub === hub);
    const count = candidates.filter(d => d.hub === hub).length;
    return { hub, count, total: rows.length, pct: 100 * count / rows.length, average: average(rows) };
  }).sort((a, b) => b.pct - a.pct);
  return { candidates, hubs, average: average(drivers) };
}

/** Compare nominal purchase costs only. Lifespan and cost per mile need more than 90 days. */
export function tireScenario(records: { source: string; cost: number }[], volume: number, share: number) {
  const program = records.filter(r => r.source === "Sourcing program");
  const domestic = records.filter(r => r.source === "Domestic");
  if (!program.length || !domestic.length) return null;
  const programPrice = sum(program, r => r.cost) / program.length;
  const domesticPrice = sum(domestic, r => r.cost) / domestic.length;
  const sourced = Math.round(volume * share / 100);
  const budget = sourced * programPrice + (volume - sourced) * domesticPrice;
  const allDomestic = volume * domesticPrice;
  // The TMT summary and the mix slider use whole percentage points.
  const recentShare = Math.round(program.length / (program.length + domestic.length) * 100);
  const recentCount = Math.round(volume * recentShare / 100);
  const currentMix = recentCount * programPrice + (volume - recentCount) * domesticPrice;
  return { domesticPrice, programPrice, sourced, allDomestic, budget, savings: allDomestic - budget, vsRecentMix: currentMix - budget };
}

/** Matches the roster cutoff used to build next week's Workforce 105 numbers. */
export function shopCarryover(orders: WorkOrder[]) {
  const cutoff = dayStart(calendarWeekStartDay(1));
  return orders.filter(o => o.outOfService && o.expectedBackAt && Date.parse(o.expectedBackAt) > cutoff);
}

export const receiptTotal = (t: Pick<FuelTxn, "gallons" | "pricePerGallon">) => Math.round(t.gallons * t.pricePerGallon * 100) / 100;

export function weeklyFuel(transactions: FuelTxn[]) {
  return Array.from({ length: 7 }, (_, i) => {
    const day = i - 7;
    const rows = transactions.filter(t => dayIndexOf(Date.parse(t.at)) === day);
    return { day, spend: sum(rows, receiptTotal), gallons: sum(rows, t => t.gallons), count: rows.length };
  });
}

/** Match the unique dispatch ID and the assigned unit before offering a draft for review. */
export function matchManifests(manifests: ManifestRow[], loads: LoadRow[], positions: VehiclePosition[]) {
  const byLoad = new Map(loads.map(l => [l.id, l]));
  const byUnit = new Map(positions.map(p => [p.unit, p]));
  return manifests.map(m => {
    const load = byLoad.get(m.loadId);
    const vehicle = byUnit.get(m.unit);
    const dispatchMatches = !!load && load.crossBorder && load.unit === m.unit && load.customer === m.customer && load.destination === m.crossing;
    const unitMatches = vehicle?.currentLoadId === m.loadId;
    return {
      ...m, load, vehicle, dispatchMatches, unitMatches,
      ready: m.status === "draft_ready" && dispatchMatches && unitMatches,
    };
  }).sort((a, b) => (a.load?.deliverAt ?? "").localeCompare(b.load?.deliverAt ?? ""));
}

/** Elapsed scheduled time only. This does not estimate miles or simulate a second truck position. */
export function scheduledProgress(load: Pick<LoadRow, "pickupAt" | "deliverAt">, now: Date) {
  const start = Date.parse(load.pickupAt);
  const duration = Date.parse(load.deliverAt) - start;
  if (!(duration > 0)) return null;
  return Math.min(100, Math.max(0, 100 * (now.getTime() - start) / duration));
}

/** Hold volume and non-fuel costs steady. Use recent WEX prices as the proxy for monthly gallons. */
export function dieselSensitivity(
  weeklyGallons: number, avgPricePerGallon: number, monthlyFuelPerMile: number, monthlyCostPerMile: number, changeCents: number,
) {
  if (avgPricePerGallon <= 0) return null;
  const change = changeCents / 100;
  return {
    weekDelta: change * weeklyGallons,
    projectedPrice: avgPricePerGallon + change,
    projectedCost: monthlyCostPerMile + change * monthlyFuelPerMile / avgPricePerGallon,
  };
}
