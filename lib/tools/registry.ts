// Every read and write in the prototype goes through callTool.
// Swap point for the real build: give a tool a `live` function and set ADAPTER=live.
import seedrandom from "seedrandom";
import { config, systemById } from "@/lib/config";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useSession } from "@/lib/store/session";
import { useAuditStore } from "@/lib/store/audit";
import { catalog } from "@/lib/tools/catalog";
import { NotImplementedError, type Role, type ToolContext, type ToolDefinition, type ToolResult } from "@/lib/tools/types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyTool = ToolDefinition<any, any>;
const tools = new Map<string, AnyTool>(catalog.map((t) => [t.id, t as AnyTool]));

export type Adapter = "mock" | "live";
let adapterOverride: Adapter | null = null;
export const setAdapter = (a: Adapter | null) => { adapterOverride = a; };
export const getAdapter = (): Adapter =>
  adapterOverride ?? ((process.env.NEXT_PUBLIC_ADAPTER ?? process.env.ADAPTER) === "live" ? "live" : "mock");

let waitForLatency = true;
/** Tests turn the simulated wait off. The latency number is still recorded. */
export const setLatencyEnabled = (on: boolean) => { waitForLatency = on; };

let callSeq = 0;
let rng = seedrandom(`${config.seed}:registry`);
export const registryRng = () => rng();
export function resetRegistry() {
  callSeq = 0;
  rng = seedrandom(`${config.seed}:registry`);
}

export const listTools = () => catalog;
export const getTool = (id: string) => tools.get(id);

const roleLabel = (r: Role) => config.roles[r].label;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function callTool<I, O>(toolId: string, input: I, ctx: ToolContext): Promise<ToolResult<O>> {
  const tool = tools.get(toolId);
  const epoch = ctx.epoch ?? useSession.getState().epoch;
  if (epoch !== useSession.getState().epoch) {
    return { callId:"expired", toolId, args:input, system:tool?.system ?? "mcleod", status:"error",
      message:"Demo was reset.", simulated:true, at:ctx.now.toISOString(), latencyMs:0 };
  }
  const callId = `call_${String(++callSeq).padStart(5, "0")}`;
  const latencyMs = 300 + Math.floor(ctx.rng() * 600);
  const at = ctx.now.toISOString();
  const audit = useAuditStore.getState().add;

  const finish = (r: Omit<ToolResult<O>, "callId" | "toolId" | "args" | "latencyMs" | "simulated" | "at">): ToolResult<O> => {
    const result: ToolResult<O> = { callId, toolId, args: input, latencyMs, simulated: true, at, ...r };
    if(epoch !== useSession.getState().epoch) return result;
    audit({
      at, actor: ctx.actor, role: ctx.role, action: tool ? tool.label : "Unknown tool", system: tool?.system, toolId,
      result: result.status, traceId: ctx.traceId, callId, detail: result.message, session: !ctx.seeded,
    });
    return result;
  };

  // 1. Unknown tool.
  if (!tool) return finish({ system: "mcleod", status: "error", message: `No tool named "${toolId}" is registered.` });

  // Adapter selection. Only the mock adapter exists; "live" fails loudly.
  if (getAdapter() === "live" && !tool.live) throw new NotImplementedError(toolId);
  const run = getAdapter() === "live" && tool.live ? tool.live : tool.mock;

  // 2. Permission check. Lives here, never in the UI.
  if (!tool.allowedRoles.includes(ctx.role)) {
    if (waitForLatency && !ctx.instant) await sleep(250);
    return finish({
      system: tool.system, status: "denied",
      message: tool.deniedReason ?? `The ${roleLabel(ctx.role)} role is not allowed to use "${tool.label}". Allowed: ${tool.allowedRoles.map(roleLabel).join(", ")}.`,
    });
  }

  // 3. Writes never run. They become approval requests.
  if (tool.access === "write" || tool.requiresApproval) {
    const summary = tool.summarize?.(input) ?? { title: tool.label, change: JSON.stringify(input) };
    const approval = useApprovalsStore.getState().add({
      title: ctx.approval?.title ?? summary.title, agentId: ctx.actor, directorSlug: ctx.approval?.directorSlug ?? "operations",
      toolId, system: tool.system, args: input, change: summary.change, retainedPct: ctx.approval?.retainedPct,
      rationale: ctx.approval?.rationale ?? "Requested during this session.", risk: ctx.approval?.risk ?? (tool.sensitivity === "restricted" ? "high" : "medium"),
      traceId: ctx.traceId, createdAt: at, seeded: !!ctx.seeded,
    });
    if (waitForLatency && !ctx.instant) await sleep(latencyMs);
    return finish({
      system: tool.system, status: "queued_for_approval", approvalId: approval.id,
      message: `Not sent. Write actions require a person. Queued as ${approval.id}.`,
    });
  }

  // 4 and 5. Run the adapter, wait the simulated latency.
  const data = (await run(input, ctx)) as O;
  if (waitForLatency && !ctx.instant) await sleep(latencyMs);
  const degraded = systemById(tool.system)?.degradedTools?.[toolId];
  if (degraded) return finish({ system: tool.system, status: "degraded", data, message: degraded });
  return finish({ system: tool.system, status: "ok", data });
}
