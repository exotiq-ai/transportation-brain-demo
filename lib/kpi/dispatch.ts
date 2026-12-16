// Whole weekly load slots, never fractional trucks or hours. A transfer moves
// existing capacity between hubs. Only confirmed shop returns add to the fleet.
import { config } from "@/lib/config";
import { emptyMileCost, sum, workforce105 } from "@/lib/kpi";
import type { CapacityPoint, CostBreakdown } from "@/lib/kpi/derive";
import { dateStrToDay, dayStart } from "@/lib/time";
import type { LoadRow, VehiclePosition } from "@/lib/tools/catalog";
import type { WorkOrder } from "@/lib/types";

const target = config.kpis.workforce105.target;

// A shop hold may be modeled once. A matched hold is never a release.
export function matchedHolds(
  orders: WorkOrder[],
  positions: Pick<VehiclePosition, "unit" | "hubId" | "status" | "currentLoadId">[],
) {
  const seen = new Set<string>();
  return orders.filter((order) => {
    const matches = positions.filter((v) => v.unit === order.unit);
    const v = matches[0];
    if (!order.outOfService || seen.has(order.unit) || matches.length !== 1 ||
        v.hubId !== order.hubId || v.status !== "in_shop" || v.currentLoadId) return false;
    seen.add(order.unit);
    return true;
  });
}

export function spareLoads(point: CapacityPoint) {
  return Math.max(0, point.capacityLoads - Math.ceil(target * point.demandLoads / 100));
}

export interface CapacityChoices {
  units: string[];
  transfers: Record<string, number>;
}

export function capacityScenario(
  points: CapacityPoint[], recipient: CapacityPoint, orders: WorkOrder[],
  choices?: CapacityChoices,
) {
  const next = points.filter((p) => p.weekStart === recipient.weekStart);
  const candidates = orders
    .filter((o) => o.hubId === recipient.hubId && o.outOfService && o.expectedBackAt &&
      Date.parse(o.expectedBackAt) > dayStart(dateStrToDay(recipient.weekStart)))
    .sort((a, b) => a.expectedBackAt!.localeCompare(b.expectedBackAt!))
    .slice(0, recipient.trucksInShop);
  const donors = next.filter((p) => p.hubId !== recipient.hubId)
    .map((p) => ({ ...p, spare: spareLoads(p) }))
    .sort((a, b) => b.spare - a.spare);
  const available = sum(donors, (p) => p.spare);

  // Auto-balance uses the fewest early releases, preferring units scheduled
  // back soonest. Draw remaining slots from the largest buffers first.
  const minimum = Math.ceil(Math.max(0, recipient.gapLoads - available) / recipient.loadsPerDriver);
  const units = choices
    ? candidates.filter((o) => choices.units.includes(o.unit))
    : candidates.slice(0, minimum);
  const restored = Math.floor(units.length * recipient.loadsPerDriver);
  let need = Math.max(0, recipient.gapLoads - restored);
  const sources = donors.map((p) => {
    const requested = choices ? choices.transfers[p.hubId] ?? 0 : need;
    const loads = Number.isFinite(requested) ? Math.max(0, Math.min(p.spare, Math.floor(requested))) : 0;
    need = Math.max(0, need - loads);
    return { ...p, loads, after: workforce105(p.capacityLoads - loads, p.demandLoads) };
  });
  const incoming = sum(sources, (p) => p.loads);
  const projectedLoads = recipient.capacityLoads + restored + incoming;
  const projected = workforce105(projectedLoads, recipient.demandLoads);
  const fleet = workforce105(sum(next, (p) => p.capacityLoads) + restored, sum(next, (p) => p.demandLoads));
  const excess = Math.max(0, incoming + restored - recipient.gapLoads);
  const selection: CapacityChoices = {
    units: units.map((o) => o.unit),
    transfers: Object.fromEntries(sources.map((s) => [s.hubId, s.loads])),
  };
  return {
    available, candidates, selection, sources, projected, projectedLoads, fleet,
    incoming, restored, remaining: need, excess,
    filledPct: recipient.gapLoads ? 100 * (recipient.gapLoads - need) / recipient.gapLoads : 100,
    // Limit decisions to a balanced plan. Avoid paying for surplus capacity.
    balanced: !need && !excess && incoming + restored > 0,
  };
}

export function returnExposure(loads: LoadRow[], proposedIds: string[]) {
  const atRisk = loads.filter((l) => l.emptyReturn);
  const proposed = atRisk.filter((l) => proposedIds.includes(l.id));
  const exposed = sum(atRisk, (l) => l.emptyMiles);
  const saved = sum(proposed, (l) => l.emptyMiles);
  return {
    atRisk, proposed, exposed, saved, value: emptyMileCost(saved),
    remaining: exposed - saved, coverage: exposed ? 100 * saved / exposed : 0,
  };
}

export function dieselImpact(mtd: CostBreakdown, centsPerGallon: number) {
  const mpg = config.fleet.milesPerGallon;
  const perMile = centsPerGallon / 100 / mpg;
  const toBaseline = Math.round((config.kpis.costPerMile.baseline - mtd.cpm) * mpg * 100);
  return { cpm: mtd.cpm + perMile, totalChange: perMile * mtd.miles, toBaseline };
}
