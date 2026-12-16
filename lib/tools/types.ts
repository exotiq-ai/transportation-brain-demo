// The contract between UI/agents and every system. This file survives into the real build.
import type { Severity } from "@/lib/types";

export type SystemId =
  | "samsara" | "mcleod" | "tmt" | "pcmiler" | "xpertfuel" | "litecheck"
  | "gmtransport" | "eia" | "fmcsa" | "dat" | "wex" | "prepass"
  | "contpaqi" | "borderconnect" | "onprem_sql";

export type AccessMode = "read" | "write";
export type Sensitivity = "normal" | "restricted"; // restricted = payroll, customs
export type Role = "ceo" | "vp_operations";

export interface ToolDefinition<I, O> {
  id: string; // "samsara.getVehicleLocations"
  system: SystemId;
  label: string; // human readable
  description: string; // must include the word "simulated"
  access: AccessMode;
  sensitivity: Sensitivity;
  allowedRoles: Role[];
  requiresApproval: boolean; // true for every write
  /** Plain-language reason shown when a role is not allowed. */
  deniedReason?: string;
  /** For write tools: how to describe the proposed change in the approvals queue. */
  summarize?: (input: I) => { title: string; change: string };
  mock: (input: I, ctx: ToolContext) => Promise<O>;
  live?: (input: I, ctx: ToolContext) => Promise<O>;
}

export interface ToolContext {
  role: Role;
  actor: string; // agent id or "user"
  now: Date; // fixed demo clock
  rng: () => number; // seeded
  /** A reset invalidates any pending work in the previous session. */
  epoch?: number;
  /** Groups calls into one explainable trace. */
  traceId?: string;
  /** Background (overnight) runs record a simulated latency but do not wait for it. */
  instant?: boolean;
  /** True for events created by the seeded overnight run rather than this session. */
  seeded?: boolean;
  /** Extra context attached to an approval request when a write tool is called. */
  approval?: { rationale: string; risk: Severity; directorSlug: string; retainedPct?: number; title?: string };
}

export type ToolStatus = "ok" | "denied" | "queued_for_approval" | "degraded" | "error";

export interface ToolResult<O> {
  callId: string;
  toolId: string;
  system: SystemId;
  args: unknown;
  status: ToolStatus;
  data?: O;
  message?: string; // reason for denied / degraded / error
  latencyMs: number;
  simulated: true;
  at: string; // ISO time
  /** Set when a write was queued instead of executed. */
  approvalId?: string;
}

export class NotImplementedError extends Error {
  constructor(public toolId: string) {
    super(
      `Tool "${toolId}" needs a live adapter. ADAPTER=live is set, but only the mock adapter exists in this prototype. ` +
        `Add a "live" function to this tool in lib/tools/catalog.ts, or set ADAPTER=mock.`,
    );
    this.name = "NotImplementedError";
  }
}
