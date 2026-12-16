import { beforeEach, describe, expect, it } from "vitest";
import { manifestPlan } from "@/lib/agents/plans/governance";
import { runPlan } from "@/lib/agents/run";
import { borderDesk, financeDesk, maintenanceDesk, readPayroll, safetyDesk } from "@/lib/departmentSelectors";
import { sum } from "@/lib/kpi";
import { coachingView, dieselSensitivity, matchManifests, receiptTotal, scheduledProgress, shopCarryover, tireScenario, weeklyFuel } from "@/lib/kpi/department";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useAuditStore } from "@/lib/store/audit";
import { calendarWeekStartDay, dayStart, iso } from "@/lib/time";
import { setLatencyEnabled } from "@/lib/tools/registry";

beforeEach(() => {
  setLatencyEnabled(false);
  useAuditStore.getState().reset();
  useApprovalsStore.getState().reset();
});

describe("director desks", () => {
  it("checks the second WEX receipt against its historical ping and reconciles daily spending", async () => {
    const { view, traceId } = await financeDesk("ceo");
    const check = view.checks[0];
    expect(check.flag.minutesApart).toBe(40);
    expect(check.vehicle.lastPingAt).toEqual(check.flag.at[1]);
    expect(check.vehicle.location).toBe(check.flag.locations[0]);
    expect(view.days).toHaveLength(7);
    expect(sum(view.days, r => r.count)).toBe(view.fuel.summary.transactions);
    expect(sum(view.days, r => r.spend)).toBeCloseTo(sum(view.fuel.transactions, receiptTotal), 2);
    expect(view.costs.cpm).toBeCloseTo(2.03);
    const last = { ...view.fuel.transactions[0], at: iso(dayStart(0) - 1) };
    expect(weeklyFuel([last, { ...last, at: iso(dayStart(0)) }])[6].count).toBe(1);
    const audit = useAuditStore.getState();
    expect(audit.traces[traceId].calls.some(c => c.system === "contpaqi")).toBe(false);
    expect(audit.events.every(e => e.traceId === traceId)).toBe(true);
  });

  it("reprices the fuel component only at the existing consumption rate", () => {
    expect(dieselSensitivity(1000, 4, 0.8, 2, 25)).toEqual({ weekDelta: 250, projectedPrice: 4.25, projectedCost: 2.05 });
    expect(dieselSensitivity(500, 5, 0.7, 1.99, -10)?.weekDelta).toBe(-50);
    expect(dieselSensitivity(500, 0, 0, 1.99, 0)).toBeNull();
  });

  it.each(["ceo", "vp_operations"] as const)("keeps a separate payroll denial trace for %s", async (role) => {
    const trace = await readPayroll(role);
    expect(trace.denied).toBeDefined();
    expect(trace.table).toBeUndefined();
    expect(trace.calls).toMatchObject([{ toolId: "contpaqi.getPayrollSummary", status: "denied" }]);
    expect(trace.calls[0].data).toBeUndefined();
    const audit = useAuditStore.getState();
    expect(audit.traces[trace.id]).toEqual(trace);
    expect(audit.events).toMatchObject([
      { role, traceId: trace.id, callId: trace.calls[0].callId, result: "denied" },
      { role, traceId: trace.id, result: "denied" },
    ]);
    expect(useApprovalsStore.getState().approvals).toHaveLength(0);
  });

  it("counts unavailable units consistently with the next roster cutoff", async () => {
    const { view, traceId } = await maintenanceDesk("ceo");
    expect(view.carryover.map(r => r.hubId)).toEqual(["columbus", "columbus", "columbus"]);
    const monday = dayStart(calendarWeekStartDay(1));
    const order = view.carryover[0];
    expect(shopCarryover([
      { ...order, expectedBackAt: iso(monday) },
      { ...order, expectedBackAt: iso(monday + 1) },
      { ...order, outOfService: false },
    ])).toHaveLength(1);
    expect(view.limitation).toContain("90 days");
    expect(useAuditStore.getState().traces[traceId].calls.some(c => c.status === "degraded")).toBe(true);
  });

  it("models purchase costs from the observed supplier groups, including a fully domestic order", () => {
    const records = [{ source: "Domestic", cost: 300 }, { source: "Sourcing program", cost: 87 }];
    expect(tireScenario([], 1500, 85)).toBeNull();
    expect(tireScenario(records, 1500, 0)?.savings).toBe(0);
    expect(tireScenario(records, 1500, 50)?.vsRecentMix).toBe(0);
    expect(tireScenario(records, 1500, 100)).toMatchObject({ budget: 130500, savings: 319500 });
    expect(tireScenario(records, 1050, 85)?.sourced).toBe(893);
    expect(tireScenario([...records, records[0]], 1500, 33)?.vsRecentMix).toBe(0);
  });

  it("uses driver identifiers across hubs and keeps the review line exclusive", async () => {
    const { view } = await safetyDesk("ceo");
    const { candidates, hubs, average } = coachingView(view.drivers, 75);
    expect(new Set(view.drivers.map(d => d.driverId)).size).toBe(view.drivers.length);
    expect(average).toBeGreaterThan(75);
    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates.every(d => d.score < 75)).toBe(true);
    expect(sum(hubs, h => h.count)).toBe(candidates.length);
    expect(coachingView([], 90)).toEqual({ candidates: [], hubs: [], average: 0 });
  });

  it("measures scheduled trip time without implying a GPS location", () => {
    const window = { pickupAt: iso(10), deliverAt: iso(20) };
    expect(scheduledProgress(window, new Date(15))).toBe(50);
    expect(scheduledProgress(window, new Date(1))).toBe(0);
    expect(scheduledProgress(window, new Date(25))).toBe(100);
    expect(scheduledProgress({ ...window, deliverAt: iso(10) }, new Date(10))).toBeNull();
  });

  it("requires a matching load, unit and completed draft, then queues the selected load only once", async () => {
    const { view } = await borderDesk("ceo");
    const draft = view.find(r => r.loadId === "L-20417")!;
    expect(draft.ready).toBe(true);
    expect(view.some(m => m.status === "accepted" && m.ready)).toBe(false);
    expect(matchManifests([draft], [{ ...draft.load!, unit: "NO" }], [draft.vehicle!])[0].ready).toBe(false);
    expect(matchManifests([draft], [draft.load!], [])[0].ready).toBe(false);
    const plan = manifestPlan(draft.loadId);
    const request = () => runPlan({ role: "ceo", trigger: "Manifest review", actor: "emanifest_prep", plan, instant: true });
    const { trace } = await request();
    expect(trace.calls[1].status).toBe("queued_for_approval");
    await request();
    expect(useApprovalsStore.getState().approvals).toHaveLength(1);
    expect(useApprovalsStore.getState().approvals[0]).toMatchObject({ traceId: trace.id, risk: "high", status: "pending" });
  });
});
