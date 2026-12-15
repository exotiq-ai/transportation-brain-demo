// Things a person does in the session. Each one writes an audit event.
import { FALLBACK_TEXT } from "@/lib/agents/intents";
import { route } from "@/lib/agents/router";
import { runPlan } from "@/lib/agents/run";
import { sessionNow } from "@/lib/clock";
import { config, systemById } from "@/lib/config";
import { canSeeDirector, roleLabel } from "@/lib/permissions";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useAuditStore } from "@/lib/store/audit";
import { useSession } from "@/lib/store/session";
import type { Role } from "@/lib/tools/types";
import type { ApprovalStatus } from "@/lib/types";

export function switchRole(role: Role) {
  const s = useSession.getState();
  if (s.role === role) return;
  s.openTrace(null);
  s.setRole(role);
  useAuditStore.getState().add({ at: sessionNow().toISOString(), actor: "user", role, action: `Switched role to ${roleLabel(role)}`, result: "ok", session: true });
}

/** Records a decision. Nothing is ever sent to a source system. Returns the toast text. */
export function decideApproval(id: string, status: ApprovalStatus): string {
  const role = useSession.getState().role;
  const at = sessionNow().toISOString();
  const current = useApprovalsStore.getState().approvals.find(a => a.id === id);
  if (!current || current.status !== "pending" || !canSeeDirector(role, current.directorSlug)) return "";
  const a = useApprovalsStore.getState().decide(id, status, config.roles[role].label, at);
  if (!a) return "";
  const system = a.system ? systemById(a.system)?.name ?? a.system : "the hub manager";
  const verb = status === "approved" ? "Approved" : status === "rejected" ? "Rejected" : "Changes requested";
  useAuditStore.getState().add({ at, actor: "user", role, action: `${verb}: ${a.title}`, system: a.system, toolId: a.toolId, result: status, traceId: a.traceId, session: true, detail: "Decision recorded. Nothing was sent." });
  if (status === "approved") return `Approved. In the live system this would be sent to ${system}. Nothing was sent.`;
  if (status === "rejected") return "Rejected. Nothing was sent.";
  return "Sent back to the agent for changes. Nothing was sent.";
}

let msgSeq = 0;
let activeEpoch: number | null = null;
export const isAsking = () => activeEpoch === useSession.getState().epoch;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Ask the Brain: route, run the scripted plan through the registry, stream chips then words. */
export async function askBrain(question: string): Promise<void> {
  const q = question.trim();
  if (!q || isAsking()) return;
  const s = useSession.getState();
  activeEpoch = s.epoch;
  const expired = () => s.epoch !== useSession.getState().epoch;
  const role = s.role;
  const id = `m${++msgSeq}`;
  s.pushChat({ id: `${id}q`, from: "user", text: q, role });
  s.pushChat({ id, from: "brain", text: "", role, status: "thinking", chips: [] });
  const patch = useSession.getState().patchChat;
  try {
    const match = route(q);
    if (!match) {
      await wait(350);
      if (expired()) return;
      useAuditStore.getState().add({ at: sessionNow().toISOString(), actor: "user", role, action: `Asked: ${q}`, result: "no scripted answer", session: true });
      patch(id, { text: FALLBACK_TEXT, status: "done", fallback: true });
      return;
    }
    useAuditStore.getState().add({ at: sessionNow().toISOString(), actor: "user", role, action: `Asked: ${q}`, result: "routed", session: true, detail: `Intent: ${match.intent.id}` });
    const chips: { toolId: string; system: string; status?: string }[] = [];
    const { trace, result } = await runPlan({
      trigger: q, role, actor: match.intent.actor, plan: match.plan,
      onCallStart: (toolId) => { chips.push({ toolId, system: toolId.split(".")[0] }); patch(id, { chips: [...chips] }); },
      onCallEnd: (r) => { chips[chips.length - 1] = { toolId: r.toolId, system: r.system, status: r.status }; patch(id, { chips: [...chips] }); },
    });
    if (!trace.calls.length) await wait(400);
    const words = result.answer.split(/(?<=\s)/);
    let text = "";
    patch(id, { status: "streaming", traceId: trace.id });
    for (let i = 0; i < words.length; i++) {
      if (expired()) return;
      text += words[i];
      if (i % 3 === 2 || i === words.length - 1) { patch(id, { text }); await wait(22); }
    }
    patch(id, { text: result.answer, status: "done" });
  } finally {
    if (!expired()) activeEpoch = null;
  }
}
