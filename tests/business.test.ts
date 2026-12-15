import { describe, expect, it } from "vitest";
import { loadBusiness } from "@/lib/business";
import { loadPricing } from "@/lib/agents/plans/pricing";
import { sum } from "@/lib/kpi";
import { businessView } from "@/lib/kpi/business";
import { useAuditStore } from "@/lib/store/audit";
import type { CostRow, LaneSummaryRow, LoadRow } from "@/lib/tools/catalog";

describe("CEO business performance", () => {
  it("reconciles customer revenue and cost to weekly accounts, and the pricing baseline", async () => {
    const { view, traceId } = await loadBusiness("ceo");
    const { book } = await loadPricing("ceo");
    const { customers, current, weeks } = view;
    expect(weeks).toHaveLength(12);
    expect(current.revenue * 13).toBeCloseTo(book.annualFleetRevenue);
    expect(view.annualFleetRevenue).toBe(book.annualFleetRevenue);
    expect(view.annualFleetLoads).toBe(sum(customers, c => c.loads) * 13);
    expect(view.annualFleetLoads).toBe(sum(book.portfolio, lane => lane.loads4wk) * 13);
    expect(current.cost).toBeCloseTo(view.recentCost.total);
    expect(current.operatingRatio + current.margin).toBeCloseTo(100);
    expect(view.topShare).toBeCloseTo(sum(customers.slice(0, 3), c => c.share));
    expect(sum(customers, c => c.share)).toBeCloseTo(100);
    expect(view.topShare + view.otherShare).toBeCloseTo(100);
    expect(view.largestEmpty.emptyCost).toBe(Math.max(...customers.map(c => c.emptyCost)));
    expect(sum(customers, c => c.contribution)).toBeCloseTo(current.contribution);
    expect(sum(customers, c => c.emptyCost)).toBeCloseTo(current.emptyCost);
    for (const c of customers) {
      expect(sum(c.lanes, l => l.revenue)).toBeCloseTo(c.revenue);
      expect(sum(c.lanes, l => l.contribution)).toBeCloseTo(c.contribution);
      expect(sum(c.weekly, w => w.loads)).toBe(c.loads);
      expect(c.service).toBeCloseTo(100 * c.onTime / c.loads);
    }
    for (const [i, week] of weeks.slice(-4).entries()) {
      expect(sum(customers, c => c.weekly[i].revenue)).toBeCloseTo(week.revenue);
      expect(sum(customers, c => c.weekly[i].cost)).toBeCloseTo(week.cost);
    }
    const trace = useAuditStore.getState().traces[traceId];
    expect(trace.calls).toHaveLength(3);
    expect(trace.calls.find(c => c.toolId === "mcleod.getLoads")?.data).toMatchObject({ totalRecords: current.loads, previewOnly: true, loads: expect.any(Array) });
    expect((trace.calls.find(c => c.toolId === "mcleod.getLoads")?.data as { loads: unknown[] }).loads).toHaveLength(3);
  });

  it("uses the exact contract rate and counts empty-mile costs only once", () => {
    const summary = [{ laneId: "a", week: 0, loadedMiles: 101, emptyMiles: 9, delivered: 1, onTime: 1, contractRatePerMile: 2.34 }] as LaneSummaryRow[];
    const ledger = [{ day: -1, miles: 110, fuel: 75, maintenance: 30, driverPay: 100, other: 10, tolls: 5 }] as CostRow[];
    const loads = [{ day: -1, status: "delivered", laneId: "a", loadedMiles: 101, emptyMiles: 9, revenue: 236, onTime: true }] as LoadRow[];
    const view = businessView(summary, ledger, loads);
    expect(view.customers[0].revenue).toBeCloseTo(236.34);
    expect(view.annualFleetRevenue).toEqual(3072.42);
    expect(view.annualFleetLoads).toEqual(13);
    expect(view.customers[0].emptyCost).toEqual(18);
    expect(view.customers[0].contribution).toBeCloseTo(16.34);
    expect(() => businessView(summary, ledger, [])).toThrow(/reconcile/);
    expect(() => businessView(summary, [], loads)).toThrow(/mileage/);
  });

  it("blocks VP access to customer financials", async () => {
    await expect(loadBusiness("vp_operations")).rejects.toThrow(/CEO/);
  });
});
