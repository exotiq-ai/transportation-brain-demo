import { receiptTotal } from "@/lib/kpi/department";
import { basePoints, interpolate, returnTrip, trackFor, type Track } from "@/lib/geo/routes";
import type { LoadRow, ManifestRow, VehiclePosition } from "@/lib/tools/catalog";
import type { WorkOrder } from "@/lib/types";
import { DEMO_NOW, HOUR } from "@/lib/time";

export type FleetUnit = VehiclePosition & {
  load?: LoadRow;
  order?: WorkOrder;
  manifest?: ManifestRow;
  toll?: { tolls: number; bypasses: number };
  fuel?: { spend: number; gallons: number; planPct?: number };
  route?: Track;
  start?: string;
  duration: number;
  progress: number;
};

export function movement(v: VehiclePosition, load?: LoadRow) {
  if (load) {
    const start = Date.parse(load.pickupAt);
    const duration = Date.parse(load.deliverAt) - start;
    const route = trackFor(load.originHubId, load.laneId.split(">")[1]);
    return { route, start: load.originHub, duration, progress: (DEMO_NOW.getTime() - start) / duration };
  }
  if (v.status === "empty") {
    const { track, progress, start } = returnTrip(v.unit, v.hubId);
    return {
      route: track,
      start: start.name,
      duration: ((track.length * 0.054) / Math.max(v.speedMph, 1)) * HOUR,
      progress,
    };
  }
  return { duration: 0, progress: 0 };
}

export function position(u: FleetUnit, minutes: number) {
  if (!u.route) return { point: basePoints.get(u.hubId)!, progress: 0, angle: 0 };
  const progress = Math.min(1, Math.max(0, u.progress + (minutes * 60000) / u.duration));
  return { ...interpolate(u.route, progress), progress };
}

export const statusNames: Record<string, string> = {
  late: "Behind schedule",
  loaded: "Loaded",
  empty: "Empty",
  at_hub: "At hub",
  in_shop: "In shop",
};
export const signal = (u: FleetUnit) => (u.load?.onTime === false ? "late" : u.status);
export const fleetStats = (units: FleetUnit[]) => ({
  total: units.length,
  moving: units.filter((u) => u.route).length,
  loaded: units.filter((u) => u.load).length,
  late: units.filter((u) => signal(u) === "late").length,
  empty: units.filter((u) => u.status === "empty").length,
  shop: units.filter((u) => u.status === "in_shop").length,
  parked: units.filter((u) => u.status === "at_hub").length,
  border: units.filter((u) => u.manifest).length,
});

export function fuelByUnit(txns: { unit: string; pricePerGallon: number; gallons: number }[]) {
  const fuel = new Map<string, { spend: number; gallons: number }>();
  for (const row of txns) {
    const item = fuel.get(row.unit) ?? { spend: 0, gallons: 0 };
    item.spend = (Math.round(item.spend * 100) + Math.round(receiptTotal(row) * 100)) / 100;
    item.gallons += row.gallons;
    fuel.set(row.unit, item);
  }
  return fuel;
}

export type Lens = "dispatch" | "deadhead" | "workforce" | "service";
export type Reading = { value: string; color: string; weight: number };
