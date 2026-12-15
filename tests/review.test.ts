import { beforeEach, describe, expect, it } from "vitest";
import { decideApproval, switchRole } from "@/lib/actions";
import { agenda, followUps } from "@/lib/review";
import { meetingBrief } from "@/lib/reviewBrief";
import { loadDashboard } from "@/lib/selectors";
import { resetDemo } from "@/lib/session";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useAuditStore } from "@/lib/store/audit";
import { assign, discuss, logNoteEdit, saveNote, toggleComplete, useReview } from "@/lib/store/review";
import { useSession } from "@/lib/store/session";
import { dayToDateStr } from "@/lib/time";

const topics = () => {
  const s = useSession.getState();
  return agenda(s.role, s.brain, useApprovalsStore.getState().approvals, useReview.getState());
};

describe("weekly leadership meeting", () => {
  beforeEach(async () => { await resetDemo(); });

  it("shares operations assignments while isolating notes, scope and discussion progress", async () => {
    const ceo = topics();
    expect(ceo).toHaveLength(13);
    const ops = ceo.find((t) => t.directorSlug === "operations" && t.section === "requests")!;
    const finance = ceo.find((t) => t.directorSlug === "finance")!;
    expect(assign(ops.id, "Dispatch lead", dayToDateStr(3))).toBe(true);
    saveNote("ceo", ops.id, "Private discussion");
    logNoteEdit("ceo", ops.id);
    discuss(ops.id, true);
    expect(topics().find((t) => t.id === ops.id)?.reviewed).toBe(true);
    switchRole("vp_operations");
    expect(topics()).toHaveLength(4);
    expect(topics().every((t) => t.directorSlug === "operations")).toBe(true);
    expect(followUps(topics())[0]).toMatchObject({ id: ops.id, note: "", reviewed: false });
    expect(assign(finance.id, "Finance director", dayToDateStr(1))).toBe(false);
    saveNote("vp_operations", finance.id, "Denied");
    expect(useReview.getState().notes.vp_operations[finance.id]).toBeUndefined();
    toggleComplete(ops.id);
    expect(followUps(topics())[0].assignment?.done).toBe(true);
    expect(JSON.stringify(useAuditStore.getState().events)).not.toContain("Private discussion");
    const brief = meetingBrief("vp_operations", await loadDashboard("vp_operations"), [...topics(), ...ceo]);
    expect(brief).not.toContain("Private discussion");
    expect(brief).not.toContain("Rate index");
    expect(brief).not.toContain(finance.title);
    expect(brief).toContain("Dispatch lead");
    switchRole("ceo");
    expect(followUps(topics())[0]).toMatchObject({ note: "Private discussion", assignment: { done: true } });
  });

  it("downloads an escaped, up-to-date meeting brief and wipes local work on reset", async () => {
    const decision = topics().find((t) => t.section === "decisions")!;
    const { id } = decision;
    expect(assign(id, "Hub manager", dayToDateStr(-1))).toBe(false);
    expect(assign(id, "Hub manager", dayToDateStr(1))).toBe(true);
    saveNote("ceo", id, "<script>alert('note')</script>");
    discuss(id, true);
    expect(topics().find((t) => t.id === id)?.approval?.status).toBe("pending");
    decideApproval(id, "approved");
    const report = meetingBrief("ceo", await loadDashboard("ceo"), topics());
    expect(report).toContain("5.4%");
    expect(report).toContain("Approved");
    expect(report).toContain("Hub manager");
    expect(report).not.toContain("<script>");
    expect(report).toContain("&lt;script&gt;");
    expect(report).toContain("All data is simulated");
    await resetDemo();
    expect(topics().every((t) => !t.assignment && !t.reviewed && !t.note)).toBe(true);
  });
});
