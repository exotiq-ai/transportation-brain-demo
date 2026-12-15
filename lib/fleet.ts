import { runPlan } from "@/lib/agents/run";
import { fleetStats, fuelByUnit, movement, type FleetUnit } from "@/lib/kpi/fleet";
import { dayToDateStr } from "@/lib/time";
import type { FuelResult, LoadRow, ManifestRow, VehiclePosition } from "@/lib/tools/catalog";
import type { Role } from "@/lib/tools/types";
import type { WorkOrder } from "@/lib/types";

/** One shared snapshot for the brief, fleet map, and searchable unit directory. */
export async function loadNetwork(role: Role) {
  let units: FleetUnit[] = [];
  const range = { from: dayToDateStr(-7), to: dayToDateStr(-1) };
  const { trace } = await runPlan({
    role,
    actor: "dispatch_monitor",
    trigger: "Match fleet positions to dispatch and service records",
    instant: true,
    plan: async ({ call }) => {
      const [gps, trips, maintenance, customs, tolls, fuel, plan] = await Promise.all([
        call<{ vehicles: VehiclePosition[] }>("samsara.getVehicleLocations", {}),
        call<{ loads: LoadRow[] }>("mcleod.getLoads", { status: "in_transit" }),
        call<{ workOrders: WorkOrder[] }>("tmt.getWorkOrders", {}),
        call<{ manifests: ManifestRow[] }>("borderconnect.getManifestStatus", {}),
        call<{ units: { unit: string; tolls: number; bypasses: number }[] }>("prepass.getTollActivity", range),
        role === "ceo" ? call<FuelResult>("wex.getFuelTransactions", range) : null,
        role === "ceo"
          ? call<{ drivers: { unit?: string; compliancePct: number }[] }>("xpertfuel.getFuelPlanCompliance", {})
          : null,
      ]);
      const fill = fuelByUnit(fuel?.data?.transactions ?? []);
      const loads = new Map(trips.data?.loads.map((l) => [l.id, l]));
      units = (gps.data?.vehicles ?? []).map((v) => {
        const load = v.currentLoadId ? loads.get(v.currentLoadId) : undefined;
        return {
          ...v,
          load,
          ...movement(v, load),
          manifest: customs.data?.manifests.find((m) => m.loadId === load?.id),
          order: maintenance.data?.workOrders.find((o) => o.unit === v.unit),
          toll: tolls.data?.units.find((t) => t.unit === v.unit),
          fuel: fill.has(v.unit)
            ? { ...fill.get(v.unit)!, planPct: plan?.data?.drivers.find((d) => d.unit === v.unit)?.compliancePct }
            : undefined,
        };
      });
      const stats = fleetStats(units);
      return {
        answer: `${stats.moving} of ${stats.total} tractors are moving. ${stats.late} loads are behind schedule. ${stats.shop} units are in the shop.`,
        reasoning:
          "Matched the last ping to each active load, work order and crossing by unit or load ID. Operating expenses cover the prior seven days. Movement between pickup and ETA follows simplified corridors. Projection assumes uninterrupted travel and does not forecast driver breaks.",
      };
    },
  });
  return { units, stats: fleetStats(units), traceId: trace.id };
}
export type Network = Awaited<ReturnType<typeof loadNetwork>>;
