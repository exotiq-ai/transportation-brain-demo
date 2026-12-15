import { create } from "zustand";
import type { AuditEvent, Trace } from "@/lib/types";

interface AuditState {
  events: AuditEvent[];
  traces: Record<string, Trace>;
  seq: number;
  add: (e: Omit<AuditEvent, "id" | "simulated">) => AuditEvent;
  putTrace: (t: Trace) => void;
  reset: () => void;
}

export const useAuditStore = create<AuditState>((set, get) => ({
  events: [],
  traces: {},
  seq: 0,
  add: (e) => {
    const seq = get().seq + 1;
    const event: AuditEvent = { ...e, id: `evt_${String(seq).padStart(5, "0")}`, simulated: true };
    set({ events: [...get().events, event], seq });
    return event;
  },
  putTrace: (t) => set({ traces: { ...get().traces, [t.id]: t } }),
  reset: () => set({ events: [], traces: {}, seq: 0 }),
}));
