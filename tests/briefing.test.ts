import { describe, expect, it } from "vitest";
import { runPlan } from "@/lib/agents/run";
import { route } from "@/lib/agents/router";
import { intents } from "@/lib/agents/intents";
import { loadPricing } from "@/lib/agents/plans/pricing";
import { loadNetwork } from "@/lib/fleet";
import { borderDesk, financeDesk, maintenanceDesk } from "@/lib/departmentSelectors";
import { priceScenario } from "@/lib/kpi/pricing";
import { useApprovalsStore } from "@/lib/store/approvals";
import type { Role } from "@/lib/tools/types";

async function ask(id: string, role: Role = "ceo", q?: string) {
  const trigger = q ?? intents.find(i => i.id === id)!.example;
  const match = route(trigger)!;
  expect(match.intent.id).toBe(id);
  return runPlan({ trigger, actor: match.intent.actor, plan: match.plan, instant: true, role });
}

describe("cross-system questions", () => {
  it("reconciles the modeled fleet lift with market quotes and the two executive targets", async () => {
    const { book } = await loadPricing("ceo");
    const model = priceScenario(book, book.lanes.map(l => l.laneId), { marketPct: 100, retainedPct: 100 });
    const { trace, result } = await ask("lift");
    expect(result.facts?.delta).toBeCloseTo(model.delta);
    expect(result.facts?.fleetLift).toBeCloseTo(model.fleetLift);
    expect(result.table?.rows.map(r => r[0])).toEqual(["10%", "15%"]);
    expect(trace.calls.map(c => c.system)).toEqual(["mcleod", "dat", "onprem_sql"]);
  });
  it("matches the map and work order board, with role-appropriate links", async () => {
    const { stats } = await loadNetwork("vp_operations");
    const { view } = await maintenanceDesk("ceo");
    const late = await ask("late", "vp_operations", "Show late deliveries");
    expect(late.result.facts?.count).toBe(stats.late);
    expect(late.result.links?.[0].href).toBe("/fleet?status=late");
    const shop = await ask("shop", "vp_operations", "Which units are out of service?");
    expect(shop.result.facts).toEqual({ out: stats.shop, carry: view.carryover.length });
    expect(shop.result.links?.some(l => l.href.includes("maintenance"))).toBeFalsy();
    expect((await ask("shop")).result.links?.some(l => l.href.includes("maintenance"))).toBeTruthy();
  });
  it("reads a queue or an individual load without creating a filing request", async () => {
    const before = useApprovalsStore.getState().approvals.length;
    const { view } = await borderDesk("ceo");
    const { result, trace } = await ask("border", "vp_operations", "Which manifests are open?");
    expect(result.facts?.ready).toBe(view.filter(m => m.ready).length);
    expect(result.facts?.open).toBe(view.filter(m => m.status !== "accepted").length);
    expect(result.links?.some(l => l.href.includes("/directors/crossborder"))).toBeFalsy();
    expect(trace.calls.map(c => c.system)).toEqual(["borderconnect", "mcleod", "samsara"]);
    const single = await ask("border", "ceo", "Did we file the eManifest for load L-20417?");
    expect(single.result.table?.rows[0]).toContain("L-20417");
    expect(single.result.table?.rows).toHaveLength(1);
    expect(useApprovalsStore.getState().approvals).toHaveLength(before);
    expect(route("What is the weather at the border?")).toBeNull();
  });
  it("reconciles fuel and tolls with the finance desk", async () => {
    const { view } = await financeDesk("ceo");
    const { result } = await ask("spend");
    expect(result.facts).toEqual({ fuel: view.fuel.summary.spend, tolls: view.tolls.totalTolls, compliance: view.compliance });
  });
  it("denies department models for VP operations before reading financial data", async () => {
    for (const id of ["spend", "lift"]) {
      const { result, trace } = await ask(id, "vp_operations");
      expect(result.denied).toBeDefined();
      expect(trace.calls).toHaveLength(0);
    }
  });
});
