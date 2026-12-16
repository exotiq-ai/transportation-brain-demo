// Dispatch view models. Reads, proposals and their evidence all use the
// simulated registry so the audit trail follows the operator between pages.
import { runPlan } from "@/lib/agents/run";
import { sessionNow } from "@/lib/clock";
import { config } from "@/lib/config";
import { pct } from "@/lib/format";
import { capacityView, weeklySeries, type CapacityPoint } from "@/lib/kpi/derive";
import { capacityScenario, matchedHolds, type CapacityChoices } from "@/lib/kpi/dispatch";
import { useApprovalsStore } from "@/lib/store/approvals";
import { dayToDateStr, formatDate } from "@/lib/time";
import type { AvailabilityRow, DemandRow, DieselRow, FuelResult, LaneSummaryRow, LoadRow, ScheduleChangeRow, VehiclePosition } from "@/lib/tools/catalog";
import { callTool, registryRng } from "@/lib/tools/registry";
import type { Role } from "@/lib/tools/types";
import type { Approval, WorkOrder } from "@/lib/types";

async function query<O>(role: Role, actor: string, tool: string, args: unknown) {
  const r = await callTool<unknown, O>(tool, args, { actor, role, now: sessionNow(), rng: registryRng });
  if (!r.data) throw new Error(r.message ?? tool);
  return r.data;
}

export async function loadHubTrends(role: Role) {
  const { rows } = await query<{ rows: LaneSummaryRow[] }>(role, "deadhead_analyst", "mcleod.getLaneSummary",
    { from: dayToDateStr(-84), to: dayToDateStr(-1), bucket: "week" });
  return Object.fromEntries(config.hubs.map((h) => [
    h.id, weeklySeries(rows.filter((r) => r.originHubId === h.id)),
  ]));
}

export async function loadReturns(role: Role, hubId: string) {
  const [planned, history] = await Promise.all([
    query<{ loads: LoadRow[] }>(role, "dispatch_monitor", "mcleod.getLoads", { hubId, status: "planned" }),
    query<{ changes: ScheduleChangeRow[] }>(role, "dispatch_monitor", "mcleod.getCustomerScheduleChanges", { since: dayToDateStr(-21) }),
  ]);
  const change = history.changes.find((c) => planned.loads.some((l) => c.laneIds.includes(l.laneId)));
  return { loads: planned.loads, change };
}

export async function loadShop(role: Role, hubId: string) {
  const { workOrders } = await query<{ workOrders: WorkOrder[] }>(role, "capacity_planner", "tmt.getWorkOrders", { hubId, outOfServiceOnly: true });
  const units = [...new Set(workOrders.map((order) => order.unit))];
  const { vehicles } = units.length
    ? await query<{ vehicles: VehiclePosition[] }>(role, "capacity_planner", "samsara.getVehicleLocations", { units })
    : { vehicles: [] };
  return { workOrders: matchedHolds(workOrders, vehicles), reported: units.length };
}

export async function loadDiesel(role: Role) {
  const [diesel, fuel, compliance] = await Promise.all([
    query<{ weeks: DieselRow[] }>(role, "cost_per_mile", "eia.getDieselPrice", { weeks: 1 }),
    query<FuelResult>(role, "cost_per_mile", "wex.getFuelTransactions", { from: dayToDateStr(-7), to: dayToDateStr(-1) }),
    query<{ fleetPct: number }>(role, "cost_per_mile", "xpertfuel.getFuelPlanCompliance", {}),
  ]);
  return { benchmark: diesel.weeks[0].national, paid: fuel.summary.avgPricePerGallon, compliance: compliance.fleetPct };
}

export async function loadExceptions(role: Role) {
  const { loads } = await query<{ loads: LoadRow[] }>(role, "ontime_tracker", "mcleod.getLoads", { status: "in_transit" });
  return loads.filter((l) => !l.onTime).sort((a, b) => a.deliverAt.localeCompare(b.deliverAt));
}

export const capacityTool = "mcleod.proposeCapacityTransfer";

export interface TransferArgs {
  weekStart: string;
  recipient: string;
  sources: { hub: string; loads: number }[];
  returnUnits?: string[];
}

export function activeProposal(approvals: Approval[], recipient: CapacityPoint) {
  return approvals.find((a) => {
    if (a.toolId !== capacityTool || (a.status !== "pending" && a.status !== "approved")) return false;
    const args = a.args as TransferArgs;
    return args.weekStart === recipient.weekStart && args.recipient === recipient.hub;
  });
}

export async function proposeCapacity(role: Role, recipient: CapacityPoint, choices: CapacityChoices) {
  const week = { fromWeek: recipient.weekOffset, toWeek: recipient.weekOffset };
  const { result } = await runPlan({
    role, actor: "capacity_planner", instant: true,
    trigger: `Balance ${recipient.hub} dispatch capacity for the week of ${formatDate(recipient.weekStart + "T12:00:00Z")}`,
    plan: async (ctx) => {
      const [capacity, demand, maintenance] = await Promise.all([
        ctx.call<{ weeks: AvailabilityRow[] }>("mcleod.getDriverAvailability", week),
        ctx.call<{ weeks: DemandRow[] }>("mcleod.getDemandForecast", week),
        ctx.call<{ workOrders: WorkOrder[] }>("tmt.getWorkOrders", { hubId: recipient.hubId, outOfServiceOnly: true }),
      ]);
      const points = capacityView(capacity.data?.weeks ?? [], demand.data?.weeks ?? []);
      const hub = points.find((p) => p.hubId === recipient.hubId && p.weekStart === recipient.weekStart);
      if (!hub || !maintenance.data) throw new Error("The forecast is incomplete. Refresh before submitting.");
      const plan = capacityScenario(points, hub, maintenance.data.workOrders, choices);
      if (!plan.balanced) throw new Error("Adjust capacity to match the target before submitting.");
      if (plan.selection.units.length) {
        const locations = await ctx.call<{ vehicles: VehiclePosition[] }>("samsara.getVehicleLocations", { units: plan.selection.units });
        const matched = matchedHolds(maintenance.data.workOrders, locations.data?.vehicles ?? []);
        if (plan.selection.units.some((unit) => !matched.some((o) => o.unit === unit))) {
          throw new Error("Check the selected units with the shop. TMT and Samsara do not agree. No plan was queued.");
        }
      }
      if (activeProposal(useApprovalsStore.getState().approvals, hub)) throw new Error("A plan already exists for this hub and week.");

      const donors = plan.sources.filter((s) => s.loads);
      const args: TransferArgs = {
        weekStart: hub.weekStart, recipient: hub.hub, returnUnits: plan.selection.units,
        sources: donors.map((s) => ({ hub: s.hub, loads: s.loads })),
      };
      const rationale = `${hub.hub} moves from ${pct(hub.pct)} to ${pct(plan.projected)} of contracted demand. ${plan.incoming} load slots come from other hubs and ${plan.restored} from the shop. ` +
        (plan.restored ? "TMT holds match Samsara. Maintenance must still confirm Monday releases. " : "") +
        "Dispatch must confirm driver hours and routes before any reassignment.";
      const request = await ctx.call(capacityTool, args, {
        approval: { directorSlug: "operations", title: `Cover ${hub.gapLoads} additional load slots at ${hub.hub}`, rationale, risk: "medium" },
      });
      if (request.status !== "queued_for_approval") throw new Error(request.message ?? "No request created.");
      return {
        answer: `${rationale} Held for review as ${request.approvalId}. No trucks were reassigned.`,
        reasoning: `I compared availability with contracted loads and protected the ${config.kpis.workforce105.target}% target at every contributing hub. Each early return restores an estimated ${hub.loadsPerDriver} weekly slots. I rounded the combined estimate down to whole loads. Shop dates remain unchanged.`,
        table: {
          columns: ["Hub", "Current", "Load slots", "Projected"],
          rows: [
            [hub.hub, pct(hub.pct), `+${hub.gapLoads}`, pct(plan.projected)],
            ...donors.map((s) => [s.hub, pct(s.pct), `−${s.loads}`, pct(s.after)]),
          ],
        },
        facts: { id: request.approvalId },
      };
    },
  });
  return result.facts?.id as string;
}
