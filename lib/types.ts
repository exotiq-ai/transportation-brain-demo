// Entity and envelope types shared by the data layer, tool layer, agents, and UI.
import type { Role, ToolResult } from "@/lib/tools/types";

export interface Hub { id: string; name: string; state: string }
export type TruckStatus = "loaded" | "empty" | "at_hub" | "in_shop";
export interface Truck { id: string; unit: string; hubId: string; status: TruckStatus; location: string; driverId: string; speedMph: number; lastPingAt: string; currentLoadId?: string }
export interface Driver { id: string; name: string; hubId: string; hoursRemaining: number; safetyScore: number }
export interface Customer { id: string; name: string; tier: "premium" | "standard" }
export interface Lane {
  id: string; originHubId: string; destination: string; destinationId: string; crossBorder: boolean;
  practicalMiles: number; contractRatePerMile: number; marketRatePerMile: number;
}
export type LoadStatus = "delivered" | "in_transit" | "planned";
export interface Load {
  id: string; laneId: string; customerId: string; truckId: string; pickupAt: string; deliverAt: string;
  status: LoadStatus; loadedMiles: number; emptyMiles: number; onTime: boolean;
  /** Day index of delivery relative to the demo day. */
  day: number;
  /** True when the truck came back with no freight because the usual backhaul was not there. */
  emptyReturn?: boolean;
}
export interface FuelTxn { id: string; truckId: string; unit: string; cardId: string; gallons: number; pricePerGallon: number; location: string; at: string }
export interface WorkOrder {
  id: string; truckId: string; unit: string; hubId: string; type: string; openedAt: string;
  status: "open" | "waiting_parts" | "scheduled"; outOfService: boolean; expectedBackAt?: string; estCost: number;
}

export type Severity = "high" | "medium" | "low";
export interface Exception {
  id: string; directorSlug: string; severity: Severity; title: string; summary: string; kpi: string;
  systems: string[]; traceId: string; createdAt: string; agentId: string; rank: number;
}
export type ApprovalStatus = "pending" | "approved" | "rejected" | "changes_requested";
export interface Approval {
  id: string; title: string; agentId: string; directorSlug: string; toolId?: string; system?: string;
  args: unknown; change: string; retainedPct?: number; rationale: string; risk: Severity; traceId?: string;
  status: ApprovalStatus; createdAt: string; decidedBy?: string; decidedAt?: string; seeded: boolean;
}
export interface AuditEvent {
  id: string; at: string; actor: string; role: Role; action: string; system?: string; toolId?: string;
  result: string; simulated: true; traceId?: string; callId?: string; detail?: string; session: boolean;
}
export interface AnswerTable { columns: string[]; rows: (string | number)[][]; align?: ("left" | "right")[] }
export interface AnswerLink { label: string; href: string }
export interface DeniedInfo { asked: string; reason: string; whoCanApprove: string }
export interface Trace {
  id: string; trigger: string; role: Role; actor: string; at: string;
  calls: ToolResult<unknown>[]; reasoning: string; answer: string;
  table?: AnswerTable; links?: AnswerLink[]; denied?: DeniedInfo;
  /** For the morning brief: which tool calls sit behind each sentence. */
  sentences?: { text: string; callIds: string[] }[];
}
export interface MissingDataRequest { id: string; agentId: string; directorSlug: string; text: string; ask: string; systems: string[]; traceId: string }
