import { create } from "zustand";
import { sessionNow } from "@/lib/clock";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useAuditStore } from "@/lib/store/audit";
import { useSession } from "@/lib/store/session";
import { canSeeDirector } from "@/lib/permissions";
import type { Role } from "@/lib/tools/types";
import { dayToDateStr } from "@/lib/time";

export const owners: Record<string, string[]> = {
  operations: ["VP Operations", "Dispatch lead", "Hub manager"],
  maintenance: ["Maintenance director", "Shop manager"],
  pricing: ["Pricing director", "Account manager"],
  crossborder: ["Customs lead", "Border operations lead"],
  finance: ["Finance director", "Fuel desk lead"],
  safety: ["Safety director", "Driver coach"],
};

export type Assignment = { owner: string; due: string; done: boolean };
type ReviewStore = {
  // Visible teams share the work itself. Discussion notes stay with the
  // role that recorded them, even on the same Operations item.
  assignments: Record<string, Assignment>;
  discussed: Record<Role, Record<string, boolean>>;
  notes: Record<Role, Record<string, string>>;
};

const empty = (): ReviewStore => ({
  assignments: {}, discussed: { ceo: {}, vp_operations: {} }, notes: { ceo: {}, vp_operations: {} },
});

export const useReview = create<ReviewStore>(empty);

useSession.subscribe((session, last) => {
  if (session.epoch !== last.epoch) useReview.setState(empty());
});

function access(id: string) {
  const { brain, role } = useSession.getState();
  const item = [...brain.exceptions, ...brain.missing, ...useApprovalsStore.getState().approvals].find((row) => row.id === id);
  if (!item || !brain.ready || !canSeeDirector(role, item.directorSlug)) return;
  return { role, director: item.directorSlug };
}

function log(action: string) {
  const { role } = useSession.getState();
  useAuditStore.getState().add({ at: sessionNow().toISOString(), actor: "user", role, action, result: "ok", session: true,
    detail: "Local weekly review. Nothing was sent." });
}

export function assign(id: string, owner: string, due: string) {
  const ctx = access(id);
  if (!ctx || !owners[ctx.director]?.includes(owner) || !/^\d{4}-\d{2}-\d{2}$/.test(due) || due < dayToDateStr(0)) return false;
  const date = new Date(due);
  if (isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== due) return false;
  const existing = useReview.getState().assignments[id];
  if (existing?.done) return false;
  useReview.setState((s) => ({ assignments: { ...s.assignments, [id]: { owner, due, done: false } } }));
  log(`${existing ? "Updated" : "Assigned"} follow-up · ${id}`);
  return true;
}

export function toggleComplete(id: string) {
  const current = useReview.getState().assignments[id];
  if (!access(id) || !current) return;
  useReview.setState((s) => ({ assignments: { ...s.assignments, [id]: { ...current, done: !current.done } } }));
  log(`${current.done ? "Reopened" : "Completed"} follow-up · ${id}`);
}

export function discuss(id: string, discussed: boolean) {
  const ctx = access(id);
  if (!ctx) return;
  const { role } = ctx;
  useReview.setState((s) => ({ discussed: {
    ...s.discussed, [role]: { ...s.discussed[role], [id]: discussed },
  } }));
  log(`${discussed ? "Reviewed" : "Reopened"} agenda item · ${id}`);
}

export function saveNote(role: Role, id: string, value: string) {
  if (access(id)?.role !== role) return;
  const notes = useReview.getState().notes;
  const note = value.slice(0, 800);
  if (notes[role][id] === note) return;
  useReview.setState({ notes: { ...notes, [role]: { ...notes[role], [id]: note } } });
  // Audit note edits once per focus session, not once per keystroke.
}

export function logNoteEdit(role: Role, id: string) {
  if (access(id)?.role === role) log(`Edited private review note · ${id}`);
}

export function logDownload() { log("Downloaded weekly review brief"); }
