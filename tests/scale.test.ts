import { expect, it } from "vitest";
import { loadPricing } from "@/lib/agents/plans/pricing";
import { loadBusiness } from "@/lib/business";
import { config } from "@/lib/config";
import { loadNetwork } from "@/lib/fleet";
import { priceScenario } from "@/lib/kpi/pricing";
import { loadDashboard } from "@/lib/selectors";

it("reconciles the annualized CEO brief to the four-week book without publishing sales to operations", async () => {
  const { view } = await loadBusiness("ceo");
  const { book } = await loadPricing("ceo");
  const ceo = await loadDashboard("ceo");
  const vp = await loadDashboard("vp_operations");
  const network = await loadNetwork("ceo");
  const summary = (retainedPct: number) =>
    priceScenario(
      book,
      book.lanes.map((l) => l.laneId),
      { marketPct: 100, retainedPct },
    );
  expect(ceo.salesPace).toBeCloseTo(view.current.revenue * 13, 2);
  expect(ceo.salesPace).toBeCloseTo(book.annualFleetRevenue, 2);
  expect(Math.abs(ceo.salesPace! / config.fleet.annualLinehaulTarget - 1)).toBeLessThan(0.002);
  expect(summary(100).delta).toBeGreaterThan(0);
  expect(summary(88).delta).toBeLessThan(0);
  expect(summary(100).breakEven).toBeCloseTo(88.7, 1);
  expect(vp.salesPace).toBeNull();
  expect(new Set(network.units.flatMap((u) => (u.manifest ? [u.manifest.crossing] : [])))).toEqual(
    new Set(config.crossings.map((c) => c.name)),
  );
});
