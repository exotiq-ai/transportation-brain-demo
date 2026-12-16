import { beforeEach, describe, expect, it } from "vitest";
import { decideApproval, switchRole } from "@/lib/actions";
import { manifestPlan } from "@/lib/agents/plans/governance";
import { inspectSource, samples } from "@/lib/agents/plans/inspect";
import { runPlan } from "@/lib/agents/run";
import { config } from "@/lib/config";
import { loadNetwork } from "@/lib/fleet";
import { basePoints, nearby, trackFor } from "@/lib/geo/routes";
import { fuelByUnit, position, signal } from "@/lib/kpi/fleet";
import { resetDemo } from "@/lib/session";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useAuditStore } from "@/lib/store/audit";
import { listTools } from "@/lib/tools/registry";

beforeEach(async () => {
  await resetDemo();
});

describe("fleet telemetry and the simulated tool explorer", () => {
  it("joins every unit to a plotted location, dispatch and service status", async () => {
    const { units, stats, traceId } = await loadNetwork("ceo");
    expect(stats.total).toBe(config.fleet.trucks);
    expect(stats.moving + stats.parked + stats.shop).toBe(stats.total);
    expect(stats.moving).toBe(stats.empty + stats.loaded);
    expect(stats.late).toBeGreaterThan(0);
    expect(stats.border).toBeGreaterThan(0);
    expect(units.filter((u) => signal(u) === "late")).toHaveLength(stats.late);
    expect(useAuditStore.getState().traces[traceId].calls).toHaveLength(7);
    for (const u of units) {
      expect(u.load?.id).toBe(u.currentLoadId);
      expect(!!u.route).toBe(u.status === "loaded" || u.status === "empty");
      expect(!!u.order?.outOfService).toBe(u.status === "in_shop");
      expect(!!u.load?.crossBorder).toBe(!!u.manifest);
      if (u.route) {
        expect(nearby(position(u, 0).point)).toBe(u.location);
        expect(position(u, -30).progress).toBeLessThan(position(u, 0).progress);
        expect(position(u, 30).progress).toBeGreaterThan(position(u, 0).progress);
        expect(position(u, -1e6).progress).toBe(0);
        expect(position(u, 1e6).progress).toBe(1);
      } else expect(position(u, 0).point).toEqual(basePoints.get(u.hubId));
    }
  });
  it("fits opposite-direction lanes and keeps the map consistent with the truck lookup", async () => {
    const { units } = await loadNetwork("vp_operations");
    const u = units.find((v) => v.unit === "4417")!;
    expect(u.location).toBe("near Charleston, WV");
    expect(u.load?.customer).toBe("Carolina Home Products");
    expect(u.route?.points[0]).toEqual(basePoints.get("detroit"));
    expect(u.route?.points.at(-1)).toEqual(basePoints.get("charlotte"));
    expect(u.route?.points).toEqual([...trackFor("charlotte", "detroit").points].reverse());
    expect(units.some((v) => v.fuel)).toBe(false);
  });
  it("reconciles fuel spend to individually rounded receipts", () => {
    const fuel = fuelByUnit([
      { unit: "1", gallons: 1, pricePerGallon: 4.111 },
      { unit: "1", gallons: 2, pricePerGallon: 4.199 },
    ]);
    expect(fuel.get("1")).toEqual({ gallons: 3, spend: 12.51 });
  });
  it("exercises every read, keeps the TMT limit, and denies payroll for both demo roles", async () => {
    const before = useApprovalsStore.getState().approvals.length;
    expect(Object.keys(samples).sort()).toEqual(
      listTools()
        .filter((t) => t.access === "read")
        .map((t) => t.id)
        .sort(),
    );
    for (const id of Object.keys(samples)) {
      if (id === "contpaqi.getPayrollSummary") {
        for (const role of ["ceo", "vp_operations"] as const) {
          const denied = await inspectSource(id, role);
          expect(denied.calls[0].status).toBe("denied");
          expect(denied.calls[0].data).toBeUndefined();
          expect(denied.denied).toBeDefined();
          expect(denied.table).toBeUndefined();
        }
        continue;
      }
      const trace = await inspectSource(id, "ceo");
      expect(trace.calls[0].status).toBe(id === "tmt.getTireHistory" ? "degraded" : "ok");
      expect(trace.calls[0].data).toBeDefined();
    }
    await expect(inspectSource("mcleod.requestCheckIn", "ceo")).rejects.toThrow("No read sample");
    expect(useApprovalsStore.getState().approvals).toHaveLength(before);
  });
  it("prevents out-of-scope decisions and duplicate filings", async () => {
    const store = useApprovalsStore;
    const seeded = store.getState().approvals.find((a) => a.system === "borderconnect")!;
    const load = (seeded.args as { loadId: string }).loadId;
    switchRole("vp_operations");
    expect(decideApproval(seeded.id, "approved")).toBe("");
    switchRole("ceo");
    expect(decideApproval(seeded.id, "approved")).toContain("Nothing was sent");
    expect(decideApproval(seeded.id, "rejected")).toBe("");
    const ask = (id: string) =>
      runPlan({ role: "ceo", actor: "emanifest_prep", trigger: "Review draft", plan: manifestPlan(id), instant: true });
    expect((await ask(load)).trace.calls).toHaveLength(1);
    const u = (await loadNetwork("ceo")).units.find((u) => u.manifest?.status === "not_started")!;
    expect((await ask(u.currentLoadId!)).result.answer).toContain("No draft exists");
    expect(store.getState().approvals).toHaveLength(4);
  });

  it("allows a filing proposal from Ops, with CEO review and a working Ops link", async () => {
    switchRole("vp_operations");
    const ask = () =>
      runPlan({
        role: "vp_operations",
        actor: "emanifest_prep",
        trigger: "Check manifest",
        plan: manifestPlan("L-20417"),
        instant: true,
      });
    const proposal = await ask();
    expect(proposal.trace.calls[1].status).toBe("queued_for_approval");
    expect(proposal.result.links?.[0].href).toBe("/fleet?status=border");
    expect(decideApproval(proposal.trace.calls[1].approvalId!, "approved")).toBe("");
    expect((await ask()).trace.calls).toHaveLength(1);
    expect(useApprovalsStore.getState().approvals).toHaveLength(5);
  });

  it("drops stale plan calls and audit events after reset", async () => {
    let resume!: () => void;
    const barrier = new Promise<void>((resolve) => {
      resume = resolve;
    });
    const old = runPlan({
      role: "ceo",
      actor: "emanifest_prep",
      trigger: "stale",
      instant: true,
      plan: async (ctx) => {
        await barrier;
        return manifestPlan("L-20417")(ctx);
      },
    });
    await resetDemo();
    const count = useAuditStore.getState().events.length;
    resume();
    const { trace } = await old;
    expect(trace.calls[0].status).toBe("error");
    expect(useAuditStore.getState().events).toHaveLength(count);
    expect(Object.values(useAuditStore.getState().traces).some((t) => t.trigger === "stale")).toBe(false);
    expect(useApprovalsStore.getState().approvals).toHaveLength(4);
  });
});
