// The five storyline threads must fall out of the tools and the KPI functions.
import { describe, expect, it } from "vitest";
import { config } from "@/lib/config";
import { deadheadPct, sum } from "@/lib/kpi";
import { capacityView, costBreakdown, fleetRateIndex, hubBreakdown, laneViews, weeklySeries } from "@/lib/kpi/derive";
import type { AvailabilityRow, CostRow, DemandRow, FuelResult, LaneSummaryRow, LoadRow, MarketRateRow, VehiclePosition } from "@/lib/tools/catalog";
import { callTool, registryRng } from "@/lib/tools/registry";
import type { ToolContext } from "@/lib/tools/types";
import { DEMO_NOW, dayToDateStr, monthToDate } from "@/lib/time";

const ctx: ToolContext = { role: "ceo", actor: "test", now: DEMO_NOW, rng: registryRng };
const get = async <O,>(id: string, input: unknown) => (await callTool<unknown, O>(id, input, ctx)).data!;
const r1 = (v: number) => v.toFixed(1);

describe("seeded storyline", () => {
  it("1. deadhead: fleet 5.4%, Detroit 8.1%, three lanes empty on Thursday", async () => {
    const { rows } = await get<{ rows: LaneSummaryRow[] }>("mcleod.getLaneSummary", { from: dayToDateStr(-84), to: dayToDateStr(-1), bucket: "week" });
    const series = weeklySeries(rows);
    expect(series).toHaveLength(12);
    const now = series[series.length - 1];
    expect(r1(now.deadhead)).toBe("5.4");
    expect(Number(r1(series[series.length - 2].deadhead))).toBeLessThanOrEqual(5.2);
    const hubs = hubBreakdown(rows.filter((r) => r.week === 0));
    expect(r1(hubs.find((h) => h.hubId === "detroit")!.deadhead)).toBe("8.1");
    for (const h of hubs.filter((x) => x.hubId !== "detroit")) expect(h.deadhead).toBeLessThan(6);
    const { loads } = await get<{ loads: LoadRow[] }>("mcleod.getLoads", { from: dayToDateStr(-7), to: dayToDateStr(-1), hubId: "detroit" });
    const empty = loads.filter((l) => l.emptyReturn);
    expect(new Set(empty.map((l) => l.laneId)).size).toBe(3);
    expect(new Set(empty.map((l) => l.day))).toEqual(new Set([-6]));
    // Without those returns Detroit sits near its normal level.
    const rest = loads.filter((l) => !l.emptyReturn);
    expect(deadheadPct(sum(rest, (l) => l.loadedMiles), sum(rest, (l) => l.emptyMiles))).toBeLessThan(5.6);
  });
  it("2. six lanes with on-time above 98% and rate index below 92", async () => {
    const { rows } = await get<{ rows: LaneSummaryRow[] }>("mcleod.getLaneSummary", { from: dayToDateStr(-28), to: dayToDateStr(-1), bucket: "week" });
    const { rates } = await get<{ rates: MarketRateRow[] }>("dat.getMarketRates", {});
    const views = laneViews(rows.filter((r) => r.week === 0), rows, rates);
    const under = views.filter((v) => v.underpriced);
    expect(under).toHaveLength(6);
    expect(sum(under, (u) => u.annualValue)).toBeGreaterThan(500_000);
    expect(fleetRateIndex(views)).toBeLessThan(100);
  });
  it("3. Workforce 105: Columbus at 101% next week, four on time off, three trucks in the shop", async () => {
    const { weeks: a } = await get<{ weeks: AvailabilityRow[] }>("mcleod.getDriverAvailability", { fromWeek: 1, toWeek: 4 });
    const { weeks: d } = await get<{ weeks: DemandRow[] }>("mcleod.getDemandForecast", { fromWeek: 1, toWeek: 4 });
    const view = capacityView(a, d);
    const col = view.find((v) => v.hubId === "columbus" && v.weekOffset === 1)!;
    expect(col.pct.toFixed(0)).toBe("101");
    expect(col.timeOff).toBe(4);
    expect(col.trucksInShop).toBe(3);
    for (const v of view.filter((x) => !(x.hubId === "columbus" && x.weekOffset === 1))) expect(v.pct).toBeGreaterThanOrEqual(config.kpis.workforce105.target);
    const { outOfServiceUnits } = await get<{ outOfServiceUnits: number }>("tmt.getWorkOrders", { hubId: "columbus", outOfServiceOnly: true });
    expect(outOfServiceUnits).toBe(3);
  });
  it("4. one fuel card with two fills 40 minutes apart in different places", async () => {
    const fuel = await get<FuelResult>("wex.getFuelTransactions", { from: dayToDateStr(-7), to: dayToDateStr(-1) });
    expect(fuel.flags).toHaveLength(1);
    expect(fuel.flags[0].minutesApart).toBe(40);
    expect(fuel.flags[0].locations[0]).not.toBe(fuel.flags[0].locations[1]);
  });
  it("5. cost per mile: $2.03 month to date, $1.99 last month, fuel is the top driver", async () => {
    const { mtd, lastMonth } = monthToDate();
    const cur = costBreakdown((await get<{ rows: CostRow[] }>("onprem_sql.getCostLedger", { from: dayToDateStr(mtd.fromDay), to: dayToDateStr(mtd.toDay) })).rows);
    const prev = costBreakdown((await get<{ rows: CostRow[] }>("onprem_sql.getCostLedger", { from: dayToDateStr(lastMonth.fromDay), to: dayToDateStr(lastMonth.toDay) })).rows);
    expect(cur.cpm.toFixed(2)).toBe("2.03");
    expect(prev.cpm.toFixed(2)).toBe("1.99");
    const deltas = Object.entries(cur.perMile).map(([k, v]) => [k, v - prev.perMile[k as keyof typeof prev.perMile]] as const).sort((x, y) => y[1] - x[1]);
    expect(deltas[0][0]).toBe("fuel");
  });
  it("unit 4417 is a Detroit truck, loaded, with a load and an ETA", async () => {
    const { vehicles } = await get<{ vehicles: VehiclePosition[] }>("samsara.getVehicleLocations", { units: ["4417"] });
    expect(vehicles[0]).toMatchObject({ unit: "4417", hubId: "detroit", status: "loaded" });
    const { loads } = await get<{ loads: LoadRow[] }>("mcleod.getLoads", { unit: "4417" });
    expect(loads).toHaveLength(1);
    expect(new Date(loads[0].deliverAt).getTime()).toBeGreaterThan(DEMO_NOW.getTime());
  });
  it("load L-20417 is a cross-border load with a drafted manifest", async () => {
    const { manifests } = await get<{ manifests: { loadId: string; status: string }[] }>("borderconnect.getManifestStatus", { loadIds: ["L-20417"] });
    expect(manifests).toHaveLength(1);
    expect(manifests[0].status).toBe("draft_ready");
  });
  it("fleet size comes from config", async () => {
    const { vehicles } = await get<{ vehicles: VehiclePosition[] }>("samsara.getVehicleLocations", {});
    expect(vehicles).toHaveLength(config.fleet.trucks);
  });
});
