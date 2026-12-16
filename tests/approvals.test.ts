import { beforeEach, describe, expect, it } from "vitest";
import { approvalRows, clipboardText, matchingRows } from "@/components/approvals/model";
import { decideApproval, switchRole } from "@/lib/actions";
import { loadPricing, queuePrices } from "@/lib/agents/plans/pricing";
import { usd } from "@/lib/format";
import { priceScenario } from "@/lib/kpi/pricing";
import { resetDemo } from "@/lib/session";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useAuditStore } from "@/lib/store/audit";
import type { Role } from "@/lib/tools/types";

const requests = (role: Role = "ceo") => approvalRows(
  role, useApprovalsStore.getState().approvals, useAuditStore.getState().traces,
);

beforeEach(async () => { await resetDemo(); });

describe("approval inbox", () => {
  it("shows only supporting records for the requested action", async () => {
    const [swap, rate, manifest, card] = requests();
    expect(swap.evidence?.lines).toHaveLength(2);
    expect(swap.context).toMatch(/empty mi avoided/);
    expect(swap.impact).toMatch(/est. savings/);
    expect(rate.evidence?.lines).toHaveLength(2);
    const { book } = await loadPricing("ceo");
    const changes = (rate.a.args as { changes: { laneId: string }[] }).changes;
    const quoted = priceScenario(book, changes.map(c => c.laneId), { marketPct: 100, retainedPct: 100 });
    expect(rate.impact).toEqual(`+${usd(quoted.delta)} / yr`);
    expect(manifest.a.risk).toBe("high");
    expect(manifest.link?.href).toContain((manifest.a.args as { loadId: string }).loadId);
    expect(manifest.evidence?.lines).toHaveLength(2);
    expect(card.evidence?.lines).toHaveLength(2);
    expect(card.context).toBe("Card stays active");
    expect(card.source).toBe("Hub manager");
  });

  it("respects volume assumptions from a custom rate proposal", async () => {
    const { book } = await loadPricing("ceo");
    const ids = [book.lanes.at(-1)!.laneId];
    const terms = { marketPct: 95, retainedPct: 80 };
    const scenario = priceScenario(book, ids, terms);
    const { id } = await queuePrices("ceo", ids, terms);
    const request = requests().find(r => r.a.id === id)!;
    expect(request.impact).toBe(`${usd(scenario.delta)} / yr`);
    expect(request.evidence?.lines).toHaveLength(1);
    expect(request.a.risk).toBe("high");
  });

  it("forms a multi-lane total from the original quotes even if the display table is unavailable", async () => {
    const { book } = await loadPricing("ceo");
    const ids = book.lanes.slice(2).map(l => l.laneId);
    const terms = { marketPct: 105, retainedPct: 82 };
    const model = priceScenario(book, ids, terms);
    const { id, traceId } = await queuePrices("ceo", ids, terms);
    const traces = useAuditStore.getState().traces;
    const rows = approvalRows("ceo", useApprovalsStore.getState().approvals, {
      ...traces, [traceId]: { ...traces[traceId], table: undefined },
    });
    expect(rows.find(r => r.a.id === id)?.impact).toBe(`${model.delta > 0 ? "+" : ""}${usd(model.delta)} / yr`);
  });

  it("sorts, filters and copies a bounded rectangular selection in display order", () => {
    const sorted = matchingRows(requests(), "", "", "", { key: "risk", desc: false });
    expect(sorted.map(r => r.a.risk)).toEqual(["high", "medium", "medium", "low"]);
    expect(matchingRows(sorted, "aPr-102", "Pricing", "medium", { key: "time", desc: true })).toHaveLength(1);
    expect(matchingRows(sorted, "aPr-102", "Pricing", "low", { key: "time", desc: true })).toHaveLength(0);
    const range = { anchor: { row: 2, col: 3 }, end: { row: 1, col: 2 } };
    expect(clipboardText(sorted, range)).toBe("Operations\tMedium\nPricing\tMedium");
    const row = { ...sorted[0], detail: "=SUM(1,1)\n\tmore" };
    const copied = clipboardText([row]);
    expect(copied.split("\n")).toHaveLength(2);
    expect(copied).toContain("'=SUM(1,1) more");
  });

  it("retains the approval gate and records exactly one decision per request", () => {
    switchRole("vp_operations");
    const visible = requests("vp_operations");
    expect(visible.map(r => r.a.directorSlug)).toEqual(["operations"]);
    expect(clipboardText(visible)).not.toContain("BorderConnect");
    expect(decideApproval("APR-103", "approved")).toBe("");
    expect(decideApproval("APR-101", "changes_requested")).toContain("Nothing was sent");
    expect(decideApproval("APR-101", "approved")).toBe("");
    const decisions = useAuditStore.getState().events.filter(e => e.result === "changes_requested");
    expect(decisions).toHaveLength(1);
    expect(decisions[0].traceId).toEqual(visible[0].traceId);
  });
});
