import { beforeEach, describe, expect, it } from "vitest";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useAuditStore } from "@/lib/store/audit";
import { callTool, listTools, registryRng, resetRegistry, setAdapter } from "@/lib/tools/registry";
import { NotImplementedError, type Role, type ToolContext } from "@/lib/tools/types";
import { DEMO_NOW, dayToDateStr } from "@/lib/time";

const ctx = (role: Role = "ceo"): ToolContext => ({ role, actor: "test", now: DEMO_NOW, rng: registryRng });

beforeEach(() => {
  useAuditStore.getState().reset();
  useApprovalsStore.getState().reset();
  resetRegistry();
  setAdapter(null);
});

describe("tool registry", () => {
  it("returns ok with data, a simulated flag, and a 300-900 ms latency", async () => {
    const r = await callTool<{ units: string[] }, { vehicles: { unit: string }[] }>("samsara.getVehicleLocations", { units: ["4417"] }, ctx());
    expect(r.status).toBe("ok");
    expect(r.simulated).toBe(true);
    expect(r.latencyMs).toBeGreaterThanOrEqual(300);
    expect(r.latencyMs).toBeLessThan(900);
    expect(r.data?.vehicles[0].unit).toBe("4417");
  });
  it("unknown tool returns error", async () => {
    const r = await callTool("nope.nothing", {}, ctx());
    expect(r.status).toBe("error");
  });
  it.each(["ceo", "vp_operations"] as const)("blocks the payroll connector before a read for %s", async (role) => {
    const toolId = "contpaqi.getPayrollSummary";
    const tool = listTools().find((t) => t.id === toolId)!;
    expect(tool.allowedRoles).toEqual([]);
    expect(tool.access).toBe("read");
    expect(tool.sensitivity).toBe("restricted");
    const result = await callTool(toolId, {}, ctx(role));
    expect(result.status).toBe("denied");
    expect(result.data).toBeUndefined();
    expect(result.message).toMatch(/Payroll role/);
    expect(result.approvalId).toBeUndefined();
    expect(useAuditStore.getState().events).toMatchObject([
      { role, toolId, callId: result.callId, result: "denied", detail: result.message },
    ]);
  });
  it("every write tool is queued for approval and never runs", async () => {
    const writes = listTools().filter((t) => t.access === "write");
    expect(writes.map((t) => t.id).sort()).toEqual(["borderconnect.submitManifest", "mcleod.proposeCapacityTransfer", "mcleod.proposeRateChange", "mcleod.reassignLoad", "mcleod.requestCheckIn"]);
    const inputs: Record<string, unknown> = {
      "borderconnect.submitManifest": { loadId: "L-20417" },
      "mcleod.proposeRateChange": { changes: [{ laneId: "a>b", lane: "A to B", currentRate: 2.4, proposedRate: 2.6 }] },
      "mcleod.proposeCapacityTransfer": { weekStart: "2027-01-25", recipient: "Columbus", sources: [{ hub: "Detroit", loads: 2 }] },
      "mcleod.requestCheckIn": { unit:"4417", loadId:"L-20518", eta:"11:42 AM", note:"Verify window." },
      "mcleod.reassignLoad": { loadIds: ["L-20701"], plan: "Test." },
    };
    for (const t of writes) {
      expect(t.requiresApproval).toBe(true);
      const before = useApprovalsStore.getState().approvals.length;
      const r = await callTool(t.id, inputs[t.id], ctx());
      expect(r.status).toBe("queued_for_approval");
      expect(r.data).toBeUndefined();
      const list = useApprovalsStore.getState().approvals;
      expect(list.length).toBe(before + 1);
      expect(list[list.length - 1].status).toBe("pending");
      expect(list[list.length - 1].toolId).toBe(t.id);
    }
  });
  it("one TMT call is degraded with its reason", async () => {
    const r = await callTool("tmt.getTireHistory", {}, ctx());
    expect(r.status).toBe("degraded");
    expect(r.message).toBe("Tire history limited to 90 days in this sample. Verify API and SQL coverage.");
    const ok = await callTool("tmt.getWorkOrders", {}, ctx());
    expect(ok.status).toBe("ok");
  });
  it("every call lands in the audit log", async () => {
    await callTool("eia.getDieselPrice", {}, ctx());
    await callTool("contpaqi.getPayrollSummary", {}, ctx("vp_operations"));
    await callTool("borderconnect.submitManifest", { loadId: "L-20417" }, ctx());
    await callTool("nope.nothing", {}, ctx());
    const events = useAuditStore.getState().events;
    expect(events.map((e) => e.result)).toEqual(["ok", "denied", "queued_for_approval", "error"]);
    expect(events.every((e) => e.simulated === true)).toBe(true);
  });
  it("ADAPTER=live fails loudly and names the tool", async () => {
    setAdapter("live");
    await expect(callTool("mcleod.getLoads", {}, ctx())).rejects.toThrow(NotImplementedError);
    await expect(callTool("mcleod.getLoads", {}, ctx())).rejects.toThrow(/mcleod\.getLoads/);
  });
  it("every tool description says simulated", () => {
    for (const t of listTools()) expect(t.description.toLowerCase()).toContain("simulated");
  });
  it("is deterministic: same call, same data", async () => {
    const args = { from: dayToDateStr(-7), to: dayToDateStr(-1) };
    const a = await callTool("mcleod.getLaneSummary", args, ctx());
    const b = await callTool("mcleod.getLaneSummary", args, ctx());
    expect(JSON.stringify(a.data)).toBe(JSON.stringify(b.data));
  });
});
