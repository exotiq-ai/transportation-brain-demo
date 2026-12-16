import { beforeEach, describe, expect, it } from "vitest";
import { approvalRows } from "@/components/approvals/model";
import { loadPricing, queuePrices } from "@/lib/agents/plans/pricing";
import { capacityTool } from "@/lib/dispatch";
import { loadNetwork } from "@/lib/fleet";
import { quoteImpact } from "@/lib/kpi/linehaul";
import { morning } from "@/lib/morning";
import { loadDashboard } from "@/lib/selectors";
import { resetDemo } from "@/lib/session";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useAuditStore } from "@/lib/store/audit";
import { useSession } from "@/lib/store/session";
import type { Role } from "@/lib/tools/types";

async function scenario() {
  await resetDemo();
  const [dashboard, network] = await Promise.all([loadDashboard("ceo"), loadNetwork("ceo")]);
  const flags = useSession.getState().brain.exceptions;
  const approvals = useApprovalsStore.getState().approvals.map((a) => ({ ...a }));
  const brief = (role: Role = "ceo") => morning(role, flags, approvals, dashboard, network, {});
  return { dashboard, network, flags, approvals, brief };
}
let state: Awaited<ReturnType<typeof scenario>>;
beforeEach(async () => {
  state = await scenario();
});

describe("brief escalation and reconciliation", () => {
  it("ties each owner decision to the exact pending request and overnight evidence", () => {
    const { calls, findings, pending } = state.brief();
    expect(findings).toHaveLength(6);
    expect(pending).toHaveLength(4);
    expect(calls.map((c) => c.id)).toEqual(["APR-103", "APR-102"]);
    for (const call of calls) {
      expect(call.href).toBe("/approvals?review=" + call.id);
      expect(findings.find((f) => f.decision?.id === call.id)?.flag.traceId).toBe(call.traceId);
    }
    expect(calls[0].title).toContain("L-20400 at Laredo");
    expect(calls[1].context).toContain("86.9%");
    expect(calls[1].measure).toBe("+$1.11M/yr");
    const report = findings.find(f => f.decision?.id === "APR-102")!.flag.summary;
    expect(report).toContain("2 of 6 lanes");
    expect(report).toContain("$1.11 million");
    expect(report).not.toContain("$2.64 million");
    const rows = approvalRows("ceo", state.approvals, useAuditStore.getState().traces);
    expect(rows.find((r) => r.a.id === "APR-102")?.evidence?.note).toContain("86.9%");
  });
  it("removes recorded decisions without replacing them with routine items", () => {
    for (const a of state.approvals) {
      if (a.id === "APR-103") a.status = "approved";
      if (a.id === "APR-102") a.status = "changes_requested";
    }
    const { calls, findings, pending } = state.brief();
    expect(calls).toEqual([]);
    expect(findings.filter((f) => f.done)).toHaveLength(2);
    expect(pending).toHaveLength(2);
  });
  it("escalates a high-risk dispatch change regardless of department and keeps VP scope intact", () => {
    state.approvals.find((a) => a.id === "APR-101")!.risk = "high";
    expect(state.brief().calls.some((c) => c.id === "APR-101")).toBe(true);
    const vp = state.brief("vp_operations");
    expect(vp.findings.every((f) => f.flag.directorSlug === "operations")).toBe(true);
    expect(vp.pending.map((p) => p.id)).toEqual(["APR-101"]);
  });
  it("distinguishes an internal cushion from uncovered contracted demand and avoids duplicate transfers", () => {
    const gap = state.dashboard.workforce.points.find((p) => p.weekOffset === 1 && p.gapLoads > 0)!;
    const ops = state.brief("vp_operations");
    expect(ops.calls.find((c) => c.title.includes("Columbus"))?.context).toMatch(
      /315 slots for 312 contracted loads.*Demand is covered/,
    );
    gap.capacityLoads = 300;
    gap.gapLoads = 28;
    expect(state.brief().calls.at(-1)?.context).toContain("12 loads uncovered");
    state.approvals.push({
      ...state.approvals[0],
      toolId: capacityTool,
      id: "transfer",
      args: { recipient: gap.hub, weekStart: gap.weekStart },
      risk: "medium",
    });
    expect(
      state
        .brief()
        .calls.map((c) => c.id)
        .sort(),
    ).toEqual(["APR-102", "APR-103", "transfer"]);
    expect(state.brief("vp_operations").calls).toHaveLength(2);
  });
  it("holds a draft with a different tractor, an absent driver or a mismatched customer", () => {
    const truck = state.network.units.find((u) => u.currentLoadId === "L-20400")!;
    const original = truck.manifest!;
    truck.manifest = { ...original, unit: "MISMATCH" };
    expect(state.brief().calls[0].title).toMatch(/^Hold/);
    truck.manifest = { ...original, customer: "MISMATCH" };
    expect(state.brief().calls[0].title).toMatch(/^Hold/);
    truck.manifest = original;
    truck.driver = "";
    expect(state.brief().calls[0].title).toMatch(/^Hold/);
  });
  it("does not turn a lower volume quote into a gain", async () => {
    const { book } = await loadPricing("ceo");
    const { id } = await queuePrices("ceo", [book.lanes.at(-1)!.laneId], { marketPct: 95, retainedPct: 80 });
    const proposal = useApprovalsStore.getState().approvals.find((a) => a.id === id)!;
    state.approvals.push(proposal);
    expect(state.brief().calls.find((c) => c.id === id)?.measure).toMatch(/^\-/);
    expect(state.brief().calls.find((c) => c.id === id)?.tone).toBe("warn");
  });
  it("suppresses estimates when the quote basis is missing or counted twice", () => {
    const basis = { ABC: { miles: 100, revenue: 220 } };
    const lane = { laneId: "ABC", proposedRate: 2.5 };
    expect(quoteImpact(basis, [lane, lane])).toBeUndefined();
    expect(quoteImpact({}, [lane])).toBeUndefined();
    expect(quoteImpact(basis, [lane], 110)).toBeUndefined();
  });
});
