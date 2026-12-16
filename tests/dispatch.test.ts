import { beforeEach, describe, expect, it } from "vitest";
import { config } from "@/lib/config";
import { activeProposal, capacityTool, loadHubTrends, loadReturns, loadShop, proposeCapacity } from "@/lib/dispatch";
import { capacityScenario, matchedHolds, dieselImpact, returnExposure, spareLoads } from "@/lib/kpi/dispatch";
import { loadDashboard } from "@/lib/selectors";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useAuditStore } from "@/lib/store/audit";

const role = "vp_operations";
const empty = { units: [], transfers: {} };
const target = config.kpis.workforce105.target;
const scenario = async () => {
  const { workforce } = await loadDashboard(role);
  const { points } = workforce;
  const short = points.find((p) => p.hubId === "columbus" && p.weekOffset === 1)!;
  const { workOrders } = await loadShop(role, short.hubId);
  return { workforce, points, short, workOrders };
};

describe("dispatch planning", () => {
  beforeEach(() => {
    useApprovalsStore.getState().reset();
    useAuditStore.getState().reset();
  });
  it("preserves whole load slots at donor hubs and keeps transfers fleet-neutral", async () => {
    const { points, short, workforce, workOrders } = await scenario();
    const alone = capacityScenario(points, short, workOrders, empty);
    expect(alone.remaining).toBe(13);
    expect(spareLoads(short)).toBe(0);
    expect(alone.available).toBe(8);
    const moves = Object.fromEntries(points.map((p) => [p.hubId, 999]));
    const max = capacityScenario(points, short, workOrders, { ...empty, transfers: moves });
    expect(max.incoming).toBe(max.available);
    expect(max.sources.every((s) => s.after >= target)).toBe(true);
    expect(max.remaining).toBe(5);
    expect(max.balanced).toBe(false);
    expect(max.fleet).toBeCloseTo(workforce.fleetNext);
  });
  it("uses the fewest conditional releases and blocks excess capacity", async () => {
    const { points, short, workOrders } = await scenario();
    const auto = capacityScenario(points, short, workOrders);
    expect(auto.selection.units).toHaveLength(2);
    expect(auto.incoming).toBe(4);
    expect(auto.restored).toBe(9);
    expect(auto.projected).toBeCloseTo(105.128);
    expect(auto.balanced).toBe(true);
    const excess = capacityScenario(points, short, workOrders, { ...auto.selection, units: workOrders.map((w) => w.unit) });
    expect(excess.excess).toBe(4);
    expect(excess.balanced).toBe(false);
    const noShop = capacityScenario(points, short, [], auto.selection);
    expect(noShop.restored).toBe(0);
    expect(noShop.remaining).toBe(9);
  });
  it("only counts distinct shop units after reconciling hub, status and open loads", async () => {
    const { workOrders: [hold] } = await scenario();
    const v = { unit: hold.unit, hubId: hold.hubId, status: "in_shop" };
    expect(matchedHolds([hold, hold], [v])).toEqual([hold]);
    for (const positions of [[], [v, v], [{ ...v, currentLoadId: "L-20400" }], [{ ...v, hubId: "other" }], [{ ...v, status: "at_hub" }]]) {
      expect(matchedHolds([hold], positions)).toEqual([]);
    }
  });
  it("queues one simulated plan, complete with McLeod, TMT and Samsara evidence, without changing the forecast", async () => {
    const { points, short, workOrders } = await scenario();
    await expect(proposeCapacity(role, short, empty)).rejects.toThrow(/target/);
    const auto = capacityScenario(points, short, workOrders);
    const id = await proposeCapacity(role, short, auto.selection);
    const approval = activeProposal(useApprovalsStore.getState().approvals, short)!;
    expect(approval.id).toBe(id);
    expect(approval.status).toBe("pending");
    expect(approval.directorSlug).toBe("operations");
    expect(approval.rationale).toContain("105.1%");
    expect(approval.change).toContain(auto.selection.units[0]);
    const trace = useAuditStore.getState().traces[approval.traceId!];
    expect(trace.role).toBe(role);
    expect(trace.calls.map((c) => c.toolId)).toEqual([
      "mcleod.getDriverAvailability", "mcleod.getDemandForecast", "tmt.getWorkOrders", "samsara.getVehicleLocations", capacityTool,
    ]);
    expect(trace.calls[4].status).toBe("queued_for_approval");
    expect(trace.calls.every((c) => c.simulated)).toBe(true);
    await expect(proposeCapacity("ceo", short, auto.selection)).rejects.toThrow(/already exists/);
    expect(useApprovalsStore.getState().approvals).toHaveLength(1);
    expect((await scenario()).points).toEqual(points);
  });
  it("compares hub and fleet deadhead over matching 12-week windows", async () => {
    const [trends, dashboard] = await Promise.all([loadHubTrends(role), loadDashboard(role)]);
    for (const hub of dashboard.deadhead.hubs) {
      const series = trends[hub.hubId];
      expect(series.map((w) => w.week)).toEqual(dashboard.deadhead.series.map((w) => w.week));
      expect(series[series.length - 1].deadhead).toBeCloseTo(hub.deadhead);
    }
  });
  it("bounds avoided mileage to actual planned loads and excludes duplicate ids", async () => {
    const { loads } = await loadReturns(role, "detroit");
    const plan = returnExposure(loads, ["L-20701", "L-20703", "L-20701", "unknown"]);
    expect(plan.proposed).toHaveLength(2);
    expect(plan.saved).toBe(471);
    expect(plan.exposed).toBe(plan.saved + plan.remaining);
    expect(plan.value).toBeCloseTo(471 * config.kpis.costPerMile.baseline);
    expect(returnExposure([], []).coverage).toBe(0);
  });
  it("estimates diesel sensitivity at the configured fuel efficiency and actual month-to-date miles", async () => {
    const { cost: { mtd } } = await loadDashboard(role);
    const neutral = dieselImpact(mtd, 0);
    expect(neutral.cpm).toBe(mtd.cpm);
    expect(neutral.toBaseline).toBe(-31);
    const drop = dieselImpact(mtd, neutral.toBaseline);
    expect(drop.cpm).toBeCloseTo(config.kpis.costPerMile.baseline);
    expect(drop.totalChange).toBeCloseTo(-0.05 * mtd.miles);
  });
});
