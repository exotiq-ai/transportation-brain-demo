// Runs a scripted plan: real registry calls, collected into one explainable trace.
import { sessionNow } from "@/lib/clock";
import { useSession } from "@/lib/store/session";
import { useAuditStore } from "@/lib/store/audit";
import { callTool, registryRng } from "@/lib/tools/registry";
import type { Role, ToolContext, ToolResult } from "@/lib/tools/types";
import type { AnswerLink, AnswerTable, DeniedInfo, Trace } from "@/lib/types";

export interface PlanCtx {
  role: Role;
  now: Date;
  question: string;
  /** True only for the overnight run: agents may draft approval requests. */
  propose: boolean;
  call: <O>(toolId: string, input: unknown, opts?: { actor?: string; approval?: ToolContext["approval"] }) => Promise<ToolResult<O>>;
}
export interface PlanResult {
  answer: string;
  reasoning: string;
  table?: AnswerTable;
  links?: AnswerLink[];
  denied?: DeniedInfo;
  facts?: Record<string, unknown>;
}
export type Plan = (ctx: PlanCtx) => Promise<PlanResult>;

let traceSeq = 0;
export const resetTraces = () => { traceSeq = 0; };

export interface RunOptions {
  trigger: string; role: Role; actor: string; plan: Plan;
  instant?: boolean; seeded?: boolean; now?: Date; propose?: boolean; question?: string;
  onCallStart?: (toolId: string) => void;
  onCallEnd?: (r: ToolResult<unknown>) => void;
}

export async function runPlan(o: RunOptions): Promise<{ trace: Trace; result: PlanResult }> {
  const epoch = useSession.getState().epoch;
  const id = `trace_${String(++traceSeq).padStart(4, "0")}`;
  const calls: ToolResult<unknown>[] = [];
  const startedAt = o.now ?? sessionNow();
  const ctx: PlanCtx = {
    role: o.role, now: startedAt, question: o.question ?? o.trigger, propose: !!o.propose,
    call: async <O,>(toolId: string, input: unknown, opts?: { actor?: string; approval?: ToolContext["approval"] }) => {
      o.onCallStart?.(toolId);
      const r = await callTool<unknown, O>(toolId, input, {
        epoch, role: o.role, actor: opts?.actor ?? o.actor, now: o.now ?? sessionNow(), rng: registryRng, traceId: id,
        instant: o.instant, seeded: o.seeded, approval: opts?.approval,
      });
      calls.push(r as ToolResult<unknown>);
      o.onCallEnd?.(r as ToolResult<unknown>);
      return r;
    },
  };
  const result = await o.plan(ctx);
  const trace: Trace = {
    id, trigger: o.trigger, role: o.role, actor: o.actor, at: startedAt.toISOString(), calls,
    reasoning: result.reasoning, answer: result.answer, table: result.table, links: result.links, denied: result.denied,
  };
  if (epoch !== useSession.getState().epoch) return { trace, result };
  const audit = useAuditStore.getState();
  audit.putTrace(trace);
  audit.add({
    at: (o.now ?? sessionNow()).toISOString(), actor: o.actor, role: o.role, action: `Agent run: ${o.trigger}`,
    result: result.denied ? "denied" : "answered", traceId: id, session: !o.seeded,
    detail: `${calls.length} tool call${calls.length === 1 ? "" : "s"}`,
  });
  return { trace, result };
}
