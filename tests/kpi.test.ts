import { describe, expect, it } from "vitest";
import {
  costPerMile, deadheadPct, emptyMileCost, isUnderpricedPremium, kpiStatus, onTimePct, rateIndex,
  repricingValuePerYear, weightedRateIndex, workforce105,
} from "@/lib/kpi";

describe("KPI definitions", () => {
  it("deadhead % = empty / (loaded + empty)", () => {
    expect(deadheadPct(950, 50)).toBeCloseTo(5.0, 6);
    expect(deadheadPct(0, 0)).toBe(0);
  });
  it("cost per mile = cost / miles", () => {
    expect(costPerMile(198, 100)).toBeCloseTo(1.98, 6);
    expect(costPerMile(10, 0)).toBe(0);
  });
  it("workforce 105 = capacity / demand x 100", () => {
    expect(workforce105(315, 300)).toBeCloseTo(105, 6);
    expect(workforce105(1, 0)).toBe(0);
  });
  it("rate index = contract / market x 100", () => {
    expect(rateIndex(2.3, 2.5)).toBeCloseTo(92, 6);
    expect(rateIndex(2.5, 0)).toBe(0);
  });
  it("on-time % = on time / delivered", () => {
    expect(onTimePct(97, 100)).toBeCloseTo(97, 6);
    expect(onTimePct(0, 0)).toBe(0);
  });
  it("weighted rate index weights lanes by loaded miles", () => {
    const v = weightedRateIndex([
      { loadedMiles: 100, contractRatePerMile: 2, marketRatePerMile: 2 },
      { loadedMiles: 300, contractRatePerMile: 1.8, marketRatePerMile: 2 },
    ]);
    expect(v).toBeCloseTo(((200 + 540) / 800) * 100, 6);
  });
  it("empty mile cost uses the $1.98 baseline", () => {
    expect(emptyMileCost(1000)).toBeCloseTo(1980, 6);
  });
  it("repricing value is the gap to market over a year, never negative", () => {
    expect(repricingValuePerYear(2.3, 2.5, 10000)).toBeCloseTo(0.2 * 10000 * 52, 6);
    expect(repricingValuePerYear(2.6, 2.5, 10000)).toBe(0);
  });
  it("premium underpriced lane needs on-time above 98 and index below 92", () => {
    expect(isUnderpricedPremium(99, 90)).toBe(true);
    expect(isUnderpricedPremium(97, 90)).toBe(false);
    expect(isUnderpricedPremium(99, 95)).toBe(false);
  });
  it("status thresholds", () => {
    expect(kpiStatus("deadhead", 5.0)).toBe("on_target");
    expect(kpiStatus("deadhead", 5.4)).toBe("watch");
    expect(kpiStatus("deadhead", 8.1)).toBe("off_target");
    expect(kpiStatus("costPerMile", 1.98)).toBe("on_target");
    expect(kpiStatus("costPerMile", 2.03)).toBe("watch");
    expect(kpiStatus("costPerMile", 2.2)).toBe("off_target");
    expect(kpiStatus("workforce105", 105.2)).toBe("on_target");
    expect(kpiStatus("workforce105", 103)).toBe("watch");
    expect(kpiStatus("workforce105", 101)).toBe("off_target");
    expect(kpiStatus("rateIndex", 100.4)).toBe("on_target");
    expect(kpiStatus("rateIndex", 97)).toBe("watch");
    expect(kpiStatus("onTime", 97.2)).toBe("on_target");
    expect(kpiStatus("onTime", 94)).toBe("off_target");
  });
});
