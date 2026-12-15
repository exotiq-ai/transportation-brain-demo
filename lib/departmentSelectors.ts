import { payrollPlan } from "@/lib/agents/plans/money";
import { runPlan, type PlanCtx } from "@/lib/agents/run";
import { num, usd, usd2 } from "@/lib/format";
import { costBreakdown } from "@/lib/kpi/derive";
import { matchManifests, shopCarryover, weeklyFuel, type DriverScore } from "@/lib/kpi/department";
import { dayToDateStr, monthToDate } from "@/lib/time";
import type { CostRow, DieselRow, FuelResult, LoadRow, ManifestRow, VehiclePosition } from "@/lib/tools/catalog";
import type { Role } from "@/lib/tools/types";
import type { WorkOrder } from "@/lib/types";

const week = { from: dayToDateStr(-7), to: dayToDateStr(-1) };
type VehicleData = { vehicles: VehiclePosition[] };
type TollData = { totalTolls: number; units: { unit: string; tolls: number; bypasses: number }[] };
type TireData = {
  installs: number; programShare: number; avgCost: number; availableDays: number;
  records: { source: string; cost: number }[];
};
type CarrierData = {
  inspections24mo: number; crashes24mo: number; vehicleOutOfServicePct: number; driverOutOfServicePct: number;
};

// Wrap reads in the same traced plans as Ask. No extra timer on a dashboard load.
function desk<T>(actor: string, trigger: string, read: (ctx: PlanCtx) => Promise<{ data: T; answer: string; reasoning: string }>) {
  return async (role: Role) => {
    let view: T | undefined;
    const { trace } = await runPlan({
      actor, trigger, role, instant: true,
      plan: async ctx => {
        const { data, answer, reasoning } = await read(ctx);
        view = data;
        return { answer, reasoning };
      },
    });
    if (view === undefined) throw new Error(`No data returned for ${trigger}`);
    return { view, traceId: trace.id };
  };
}

async function read<T>(ctx: PlanCtx, tool: string, input: unknown = {}) {
  const result = await ctx.call<T>(tool, input);
  if (!result.data) throw new Error(result.message ?? `No data for ${tool}`);
  return result.data;
}

export const financeDesk = desk("finance_director", "Reconcile fuel purchases and fleet costs", async ctx => {
  const { mtd } = monthToDate();
  const [fuel, tolls, compliance, diesel, ledger] = await Promise.all([
    read<FuelResult>(ctx, "wex.getFuelTransactions", week),
    read<TollData>(ctx, "prepass.getTollActivity", week),
    read<{ fleetPct: number }>(ctx, "xpertfuel.getFuelPlanCompliance"),
    read<{ weeks: DieselRow[] }>(ctx, "eia.getDieselPrice", { weeks: 1 }),
    read<{ rows: CostRow[] }>(ctx, "onprem_sql.getCostLedger", { from: dayToDateStr(mtd.fromDay), to: dayToDateStr(mtd.toDay) }),
  ]);
  const checks = await Promise.all(fuel.flags.map(async flag => {
    const at = flag.at[1];
    const ping = await read<VehicleData>(ctx, "samsara.getVehicleLocations", { at, units: [flag.unit] });
    return { flag, vehicle: ping.vehicles[0] };
  }));
  const costs = costBreakdown(ledger.rows);
  return {
    data: { fuel, checks, tolls, costs, compliance: compliance.fleetPct, benchmark: diesel.weeks[0], days: weeklyFuel(fuel.transactions) },
    answer: `Fuel cards recorded ${usd(fuel.summary.spend)} across ${num(fuel.summary.transactions)} purchases in seven days. ${checks.length === 1 ? "One pair needs" : checks.length + " pairs need"} a receipt check. Operating costs are ${usd2(costs.cpm)} per mile this month.`,
    reasoning: "Look for two fills on the same card within an hour in different places. Compare the second receipt with the unit’s position at that time. Use the full operating ledger for cost per mile so the fuel and toll feeds are counted only once.",
  };
});

export const readPayroll = async (role: Role) =>
  (await runPlan({ role, actor: "payroll_summary", trigger: "Review payroll by department", plan: payrollPlan })).trace;

export const maintenanceDesk = desk("maintenance_director", "Check shop availability and tire purchase costs", async ctx => {
  const [orders, tires] = await Promise.all([
    read<{ workOrders: WorkOrder[]; outOfServiceUnits: number; estCost: number }>(ctx, "tmt.getWorkOrders"),
    ctx.call<TireData>("tmt.getTireHistory", { days: 365 }),
  ]);
  const carryover = shopCarryover(orders.workOrders);
  return {
    data: { ...orders, carryover, tires: tires.data, limitation: tires.message },
    answer: `${orders.outOfServiceUnits} units are out of service. ${carryover.length} have return dates after the start of next week. ${tires.message ?? ""}`,
    reasoning: "Compare shop return estimates with Monday’s roster cutoff. For the tire scenario, apply the average purchase price from each supplier group to the selected volume. Service life and maintenance costs are outside this calculation.",
  };
});

export const safetyDesk = desk("safety_director", "Review coaching priorities and carrier inspections", async ctx => {
  const [scores, carrier, tolls] = await Promise.all([
    read<{ drivers: DriverScore[] }>(ctx, "samsara.getDriverSafetyScores"),
    read<CarrierData>(ctx, "fmcsa.getCarrierSnapshot"),
    read<TollData>(ctx, "prepass.getTollActivity", week),
  ]);
  return {
    data: { drivers: scores.drivers, carrier, units: tolls.units },
    answer: `Samsara returned ${scores.drivers.length} driver scores. The carrier snapshot covers ${carrier.inspections24mo} inspections over 24 months.`,
    reasoning: "Sort scores below the selected review line from lowest to highest, then use harsh events and idle time to break ties. Keep the carrier inspection record separate from individual scores. Bypasses belong to the unit.",
  };
});

export const borderDesk = desk("crossborder_director", "Check eManifest readiness against dispatch and telematics", async ctx => {
  const [customs, dispatch] = await Promise.all([
    read<{ manifests: ManifestRow[] }>(ctx, "borderconnect.getManifestStatus"),
    read<{ loads: LoadRow[] }>(ctx, "mcleod.getLoads", { status: "in_transit" }),
  ]);
  const positions = await read<VehicleData>(ctx, "samsara.getVehicleLocations", { units: customs.manifests.map(m => m.unit) });
  const rows = matchManifests(customs.manifests, dispatch.loads, positions.vehicles);
  return {
    data: rows,
    answer: `${rows.length} manifests are linked to the current board. ${rows.filter(r => r.ready).length} drafts match dispatch and vehicle data. No filings were sent.`,
    reasoning: "Match the load, customer, truck and crossing to dispatch. Confirm that telematics shows this load on the same truck. Only a complete draft with both matches can be queued here.",
  };
});
