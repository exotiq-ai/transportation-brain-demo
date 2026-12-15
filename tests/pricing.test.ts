import { beforeEach, describe, expect, it } from "vitest";
import { coveredLanes, laneEvidence, loadPricing, queuePrices } from "@/lib/agents/plans/pricing";
import { underpricedPlan } from "@/lib/agents/plans/money";
import { runPlan } from "@/lib/agents/run";
import { sum } from "@/lib/kpi";
import type { LaneSummaryRow } from "@/lib/tools/catalog";
import { priceScenario, portfolioSummary, pricingBook } from "@/lib/kpi/pricing";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useAuditStore } from "@/lib/store/audit";

const atMarket = { marketPct: 100, retainedPct: 100 };
beforeEach(() => {
  useAuditStore.getState().reset();
  useApprovalsStore.getState().reset();
});

describe("premium lane pricing", () => {
  it("reconciles the unrounded market opportunity with the brief, with cent-accurate quotes", async () => {
    const { book, traceId } = await loadPricing("ceo");
    const { result } = await runPlan({ role: "ceo", trigger: "Underpriced?", actor: "rate_index_monitor", plan: underpricedPlan });
    expect(book.lanes).toHaveLength(6);
    expect(book.marketGap).toBeCloseTo(Number(result.facts?.total));
    expect(book.cpm).toBeCloseTo(2.03);
    expect(useAuditStore.getState().traces[traceId].calls).toHaveLength(3);
    const model = priceScenario(book, book.lanes.map((l) => l.laneId), atMarket);
    expect(model.delta).toBeCloseTo(sum(book.lanes, (l) => (Math.round(l.marketRate * 100) / 100 - l.revenuePerMile) * l.annualMiles));
    expect(model.fleetLift).toBeLessThan(model.laneLift);
    const otherMiles = sum(book.portfolio.filter((l) => !l.underpriced), (l) => l.annualMiles);
    for (const gap of model.gaps) {
      expect(gap.shortfall + model.delta).toBeCloseTo(book.annualFleetRevenue * gap.goal / 100);
      expect(gap.perMile! * otherMiles).toBeCloseTo(gap.shortfall);
    }
  });

  it("uses the contract in effect each week when calculating the full fleet baseline", () => {
    const rows = [2.74, 2.74, 2.66, 2.66].map((contractRatePerMile, week) => ({
      week, contractRatePerMile, laneId: "A", loadedMiles: 101, emptyMiles: 7,
      loads: 1, delivered: 1, onTime: 1, revenue: Math.round(101 * contractRatePerMile),
    })) as LaneSummaryRow[];
    const book = pricingBook(rows, [], []);
    expect(book.annualFleetRevenue).toEqual(14180.4);
    expect(book.portfolio[0].annualRevenue).toEqual(book.annualFleetRevenue);
  });

  it("holds costs constant when volume falls and matches the revenue break-even point", async () => {
    const { book } = await loadPricing("ceo");
    const ids = [book.lanes[0].laneId];
    const full = priceScenario(book, ids, atMarket);
    const stress = priceScenario(book, ids, { marketPct: 100, retainedPct: 80 });
    expect(stress.included).toHaveLength(1);
    expect(full.annualFleetRevenue).toEqual(book.annualFleetRevenue);
    expect(stress.annualFleetRevenue).toEqual(full.annualFleetRevenue);
    const untouched = sum(book.portfolio.filter(l => !ids.includes(l.laneId)), l => l.annualRevenue);
    expect(stress.projectedFleetRevenue).toBeCloseTo(untouched + stress.projected);
    expect(full.projectedFleetRevenue).toBeCloseTo(untouched + full.projected);
    expect(priceScenario(book, [], atMarket).projectedFleetRevenue).toEqual(book.annualFleetRevenue);
    expect(stress.cost).toEqual(full.cost);
    expect(stress.projected).toBeCloseTo(full.projected * 0.8);
    expect(stress.newMargin).toBeCloseTo(100 * (stress.projected - stress.cost) / stress.projected);
    expect(stress.delta).toBeLessThan(0);
    expect(stress.delta).toBeCloseTo(full.sensitivity[0].delta);
    expect(priceScenario(book, ids, { ...atMarket, retainedPct: full.breakEven }).delta).toBeCloseTo(0);
    expect(priceScenario(book, [], atMarket)).toMatchObject({ delta: 0, oldMargin: 0, newMargin: 0, breakEven: 0 });
  });

  it("reconciles the full portfolio and includes empty mileage in the break-even price", async () => {
    const { book } = await loadPricing("ceo");
    const summary = portfolioSummary(book.portfolio);
    expect(summary.revenue).toBeCloseTo(book.annualFleetRevenue);
    expect(summary.profit).toBeCloseTo(summary.revenue - sum(book.portfolio, (l) => l.annualCost));
    expect(summary.margin).toBeCloseTo(100 * summary.profit / summary.revenue);
    for (const row of book.portfolio) {
      expect(row.breakEvenRate * row.annualMiles).toBeCloseTo(row.annualCost);
      expect(row.breakEvenRate).toBeGreaterThanOrEqual(book.cpm);
    }
    expect(portfolioSummary([])).toMatchObject({ margin: 0, profit: 0 });
  });

  it("counts each delivered load once and gets mileage from PC Miler", async () => {
    const { book } = await loadPricing("ceo");
    const lane = book.lanes[0];
    const { miles, customers } = await laneEvidence("ceo", lane.laneId);
    expect(miles).toEqual(lane.practicalMiles);
    expect(sum(customers, (c) => c.count)).toBe(lane.loads4wk);
    expect(sum(customers, (c) => c.share)).toBeCloseTo(100);
    expect(sum(customers, (c) => c.onTime * c.count) / lane.loads4wk).toBeCloseTo(lane.onTime4wk);
  });

  it("queues only the reviewed rates, includes evidence, and prevents conflicting requests", async () => {
    await runPlan({ role: "ceo", trigger: "Underpriced?", actor: "rate_index_monitor", plan: underpricedPlan, propose: true });
    const { book } = await loadPricing("ceo");
    const covered = coveredLanes(useApprovalsStore.getState().approvals);
    expect(covered.size).toBe(2);
    await expect(queuePrices("ceo", [book.lanes[0].laneId], atMarket)).rejects.toThrow(/no longer/);
    const ids = book.lanes.filter((l) => !covered.has(l.laneId)).map((l) => l.laneId);
    const terms = { marketPct: 105, retainedPct: 94 };
    const model = priceScenario(book, ids, terms);
    const { id, traceId } = await queuePrices("ceo", ids, terms);
    const draft = useApprovalsStore.getState().approvals.find((a) => a.id === id)!;
    expect(draft).toMatchObject({ status: "pending", risk: "high", traceId, directorSlug: "pricing" });
    expect(draft.args).toEqual({ changes: model.included.map((l) => ({ laneId: l.laneId, lane: l.lane, currentRate: l.revenuePerMile, proposedRate: l.proposedRate })) });
    expect(useAuditStore.getState().traces[traceId].calls.map((c) => c.status)).toEqual(["ok", "ok", "ok", "queued_for_approval"]);
    await expect(queuePrices("ceo", ids, terms)).rejects.toThrow(/no longer/);
    useApprovalsStore.getState().decide(id, "changes_requested", "CEO", "now");
    await queuePrices("ceo", ids, atMarket);
    expect(useApprovalsStore.getState().approvals).toHaveLength(3);
  });

  it("does not expose the pricing workspace or create pricing approvals for VP Operations", async () => {
    await expect(loadPricing("vp_operations")).rejects.toThrow(/CEO/);
    await expect(queuePrices("vp_operations", [], atMarket)).rejects.toThrow(/CEO/);
    await expect(queuePrices("ceo", [], { ...atMarket, retainedPct: 120 })).rejects.toThrow(/volume/);
    expect(useApprovalsStore.getState().approvals).toHaveLength(0);
  });
});
