import { create } from "zustand";
import type { Approval, ApprovalStatus } from "@/lib/types";

interface ApprovalsState {
  approvals: Approval[];
  seq: number;
  add: (a: Omit<Approval, "id" | "status">) => Approval;
  decide: (id: string, status: ApprovalStatus, decidedBy: string, decidedAt: string) => Approval | undefined;
  reset: () => void;
}

export const useApprovalsStore = create<ApprovalsState>((set, get) => ({
  approvals: [],
  seq: 0,
  add: (a) => {
    const seq = get().seq + 1;
    const approval: Approval = { ...a, id: `APR-${100 + seq}`, status: "pending" };
    set({ approvals: [...get().approvals, approval], seq });
    return approval;
  },
  decide: (id, status, decidedBy, decidedAt) => {
    let out: Approval | undefined;
    set({
      approvals: get().approvals.map((a) => {
        if (a.id !== id) return a;
        out = { ...a, status, decidedBy, decidedAt };
        return out;
      }),
    });
    return out;
  },
  reset: () => set({ approvals: [], seq: 0 }),
}));
