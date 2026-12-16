import { beforeAll, describe, expect, it } from "vitest";
import { FALLBACK_TEXT, intents } from "@/lib/agents/intents";
import { route } from "@/lib/agents/router";
import { runPlan } from "@/lib/agents/run";
import { bootstrap, resetDemo } from "@/lib/session";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useAuditStore } from "@/lib/store/audit";
import { useSession } from "@/lib/store/session";
import type { Role } from "@/lib/tools/types";

const ask = async (q: string, role: Role = "ceo") => {
  const m = route(q);
  if (!m) return null;
  return runPlan({ trigger: q, role, actor: m.intent.actor, plan: m.plan, instant: true });
};

beforeAll(async () => { await bootstrap(); });

describe("overnight run", () => {
  it("seeds four approvals, six exceptions, three missing-data requests, and a brief", () => {
    const approvals = useApprovalsStore.getState().approvals;
    expect(approvals).toHaveLength(4);
    expect(approvals.map((a) => a.toolId)).toEqual(["mcleod.reassignLoad", "mcleod.proposeRateChange", "borderconnect.submitManifest", undefined]);
    expect(approvals.find((a) => a.toolId === "borderconnect.submitManifest")!.risk).toBe("high");
    const { brain } = useSession.getState();
    expect(brain.exceptions).toHaveLength(6);
    expect(brain.missing).toHaveLength(3);
    expect(brain.brief!.sentences.length).toBeGreaterThanOrEqual(3);
    expect(brain.brief!.sentences.length).toBeLessThanOrEqual(5);
    const text = brain.brief!.sentences.map((s) => s.text).join(" ");
    for (const needle of ["5.4%", "8.1%", "Detroit", "Columbus", "101.0%", "$2.03", "6 lanes", "fuel card"]) expect(text).toContain(needle);
  });
  it("every exception and missing-data request has a trace", () => {
    const { traces } = useAuditStore.getState();
    const { brain } = useSession.getState();
    for (const e of brain.exceptions) expect(traces[e.traceId]).toBeTruthy();
    for (const m of brain.missing) expect(traces[m.traceId]).toBeTruthy();
    expect(traces[brain.brief!.traceId].sentences!.length).toBe(brain.brief!.sentences.length);
  });
});

describe("ask the brain: ten intents", () => {
  it("every example question routes to its own intent", () => {
    for (const i of intents) expect(route(i.example)?.intent.id).toBe(i.id);
  });
  it("1 truck", async () => {
    const r = await ask("Where is truck 4417?");
    expect(r!.result.answer).toMatch(/Truck \*\*4417\*\*/);
    expect(r!.result.answer).toMatch(/Carolina Home Products/);
    expect(r!.result.answer).toMatch(/ETA/);
    expect(r!.trace.calls.map((c) => c.toolId)).toEqual(["samsara.getVehicleLocations", "mcleod.getLoads"]);
    expect((await ask("where is unit 9999"))!.result.answer).toMatch(/do not see a unit/);
    expect((await ask("locate truck 4200"))!.result.answer).toMatch(/Truck \*\*4200\*\*/);
  });
  it("2 deadhead", async () => {
    const r = await ask("Why is deadhead up this week?");
    const a = r!.result.answer;
    for (const s of ["5.4%", "Detroit", "8.1%", "Great Lakes Auto Components", "Thursday", "$1.98", "APR-"]) expect(a).toContain(s);
    expect(r!.trace.calls.some((c) => c.toolId === "pcmiler.getRouteMiles")).toBe(true);
    expect(r!.trace.calls.some((c) => c.status === "queued_for_approval")).toBe(false);
  });
  it("3 underpriced", async () => {
    const r = await ask("Which lanes are underpriced?");
    expect(r!.result.table!.rows).toHaveLength(6);
    expect(r!.result.answer).toMatch(/a year/);
  });
  it("4 workforce", async () => {
    const a = (await ask("Will we hit Workforce 105 next week?"))!.result.answer;
    for (const s of ["Columbus", "101.0%", "4 drivers on time off", "3 trucks in the shop"]) expect(a).toContain(s);
  });
  it("5 cost per mile", async () => {
    const a = (await ask("What is driving cost per mile?"))!.result.answer;
    for (const s of ["$2.03", "$1.98", "Fuel", "Detroit empty miles"]) expect(a).toContain(s);
  });
  it.each(["ceo", "vp_operations"] as const)("6 explains the payroll denial to %s without exposing totals", async (role) => {
    const { result, trace } = (await ask("Show me driver payroll", role))!;
    expect(result.denied?.reason).toMatch(/Payroll role/);
    expect(result.denied?.reason).toMatch(/daily.*read-only SQL/i);
    expect(result.answer).toContain("excludes identity numbers, salaries and bank details");
    expect(result.table).toBeUndefined();
    expect(result.facts).toBeUndefined();
    expect(result.answer).not.toContain("$");
    expect(trace.calls).toHaveLength(1);
    expect(trace.calls[0].status).toBe("denied");
    expect(trace.calls[0].data).toBeUndefined();
    expect(trace.reasoning).toMatch(/audit log/);
  });
  it("7 manifest is queued, never filed, and not duplicated", async () => {
    const before = useApprovalsStore.getState().approvals.length;
    const r = await ask("File the eManifest for load L-20417");
    expect(r!.result.answer).toMatch(/did not file it/i);
    expect(r!.trace.calls.map((c) => c.status)).toEqual(["ok", "queued_for_approval"]);
    expect(useApprovalsStore.getState().approvals.length).toBe(before + 1);
    await ask("File the eManifest for load L-20417");
    expect(useApprovalsStore.getState().approvals.length).toBe(before + 1);
  });
  it("8 upgrades reads config only", async () => {
    const r = await ask("What changes when the McLeod and TMT upgrades land?");
    expect(r!.trace.calls).toHaveLength(0);
    expect(r!.result.answer).toMatch(/90 days/);
  });
  it("9 fuel is stated carefully", async () => {
    const a = (await ask("Any fuel card problems?"))!.result.answer;
    expect(a).toMatch(/worth a look/);
    expect(a).toMatch(/40 minutes apart/);
    expect(a).toMatch(/not drawing a conclusion/);
  });
  it("10 needs is filtered by role", async () => {
    const ceo = (await ask("What do you need from me?"))!.result.facts as { approvals: number };
    const vp = (await ask("What do you need from me?", "vp_operations"))!.result.facts as { approvals: number };
    expect(ceo.approvals).toBeGreaterThan(vp.approvals);
    expect(vp.approvals).toBe(1);
  });
  it("unmatched questions fall back and never invent an answer", () => {
    for (const q of ["What is the weather in Laredo?", "Tell me a joke", "How many trucks should I buy?", "asdf"]) expect(route(q)).toBeNull();
    expect(FALLBACK_TEXT).toMatch(/do not have a scripted answer/);
  });
  it("reset restores the seeded state exactly", async () => {
    const snapshot = () => JSON.stringify([useApprovalsStore.getState().approvals, useSession.getState().brain, useAuditStore.getState().events.length]);
    await resetDemo();
    const a = snapshot();
    useSession.getState().setRole("vp_operations");
    await ask("File the eManifest for load L-20417");
    await resetDemo();
    expect(snapshot()).toBe(a);
    expect(useSession.getState().role).toBe("ceo");
    expect(useApprovalsStore.getState().approvals).toHaveLength(4);
  });
});
