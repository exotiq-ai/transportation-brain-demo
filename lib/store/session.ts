import { create } from "zustand";
import type { Exception, MissingDataRequest } from "@/lib/types";
import type { Role } from "@/lib/tools/types";

export interface BriefSentence { text: string; directorSlug: string }
export interface Brain {
  ready: boolean;
  exceptions: Exception[];
  brief: { lostBackhauls: number; sentences: BriefSentence[]; traceId: string } | null;
  missing: MissingDataRequest[];
}
export interface ChatMessage {
  id: string; from: "user" | "brain"; text: string; role: Role;
  status?: "thinking" | "streaming" | "done"; chips?: { toolId: string; system: string; status?: string }[];
  traceId?: string; fallback?: boolean;
}

interface SessionState {
  role: Role;
  /** Bumped on reset so cached dashboard data is thrown away. */
  epoch: number;
  brain: Brain;
  traceOpen: string | null;
  askOpen: boolean;
  demoStep: number | null;
  chat: ChatMessage[];
  /** System Map view, held here so the guided demo can drive it. */
  january: boolean;
  setRole: (r: Role) => void;
  setBrain: (b: Brain) => void;
  openTrace: (id: string | null) => void;
  setAskOpen: (v: boolean) => void;
  setDemoStep: (s: number | null) => void;
  setJanuary: (v: boolean) => void;
  pushChat: (m: ChatMessage) => void;
  patchChat: (id: string, patch: Partial<ChatMessage>) => void;
  hardReset: () => void;
}

const emptyBrain: Brain = { ready: false, exceptions: [], brief: null, missing: [] };

export const useSession = create<SessionState>((set, get) => ({
  role: "ceo",
  epoch: 0,
  brain: emptyBrain,
  traceOpen: null,
  askOpen: false,
  demoStep: null,
  chat: [],
  january: false,
  setRole: (role) => set({ role }),
  setBrain: (brain) => set({ brain }),
  openTrace: (traceOpen) => set({ traceOpen }),
  setAskOpen: (askOpen) => set({ askOpen }),
  setDemoStep: (demoStep) => set({ demoStep }),
  setJanuary: (january) => set({ january }),
  pushChat: (m) => set({ chat: [...get().chat, m] }),
  patchChat: (id, patch) => set({ chat: get().chat.map((m) => (m.id === id ? { ...m, ...patch } : m)) }),
  hardReset: () => set({ role: "ceo", epoch: get().epoch + 1, brain: emptyBrain, traceOpen: null, askOpen: false, demoStep: null, chat: [], january: false }),
}));
