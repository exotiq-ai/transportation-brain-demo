import { actorName, directorBySlug } from "@/lib/config";
import { visibleTo } from "@/lib/permissions";
import type { Assignment } from "@/lib/store/review";
import type { Brain } from "@/lib/store/session";
import type { Role } from "@/lib/tools/types";
import type { Approval, ApprovalStatus, Severity } from "@/lib/types";

export const approvalLabel: Record<ApprovalStatus, string> = {
  approved: "Approved", pending: "Pending approval", rejected: "Rejected", changes_requested: "Changes requested",
};

export const sections = {
  issues: "Issues", requests: "Data requests", decisions: "Decisions", tasks: "Follow-ups",
} as const;

export type Section = keyof typeof sections;
export type Topic = {
  viewer: Role; id: string; section: Exclude<Section, "tasks">; directorSlug: string;
  title: string; detail: string; task: string; systems: string[]; agentId: string;
  traceId?: string; severity?: Severity; approval?: Approval; href: string;
  department: string; assignment?: Assignment; reviewed: boolean; note: string;
};

// Discussion prompts and proposed next steps, not claims about connected systems.
const prompts: Record<string, { task: string; title?: string; path?: string }> = {
  deadhead_analyst: { task: "Confirm return freight and check the two proposed dispatch swaps.", path: "/directors/operations?tab=deadhead#kpis" },
  capacity_planner: { task: "Verify shop release dates and balance spare slots across hubs.", path: "/directors/operations?tab=workforce#kpis" },
  cost_per_mile: { task: "Separate the fuel price change from avoidable empty miles." },
  rate_index_monitor: { task: "Choose the contracts to reopen and confirm the minimum rate for each." },
  emanifest_prep: { task: "Check the customs draft against the load record before authorizing release." },
  fuel_spend: { task: "Reconcile both receipts with the unit history before drawing conclusions." },
  tire_program: { title: "Tire history beyond 90 days", task: "Confirm the earliest available install date and when full history can be verified." },
  ontime_tracker: { title: "Detention time at customer docks", task: "Identify who records arrival and release times. Bring a sample load to the next review.", path: "/directors/operations?tab=ontime#kpis" },
  lane_profitability: { title: "Missing Argus TPS data", task: "Confirm which lane costs require Argus TPS and whether access should be requested.", path: "/systems" },
};

export function agenda(role: Role, brain: Brain, approvals: Approval[], state: {
  assignments: Record<string, Assignment>;
  discussed: Record<Role, Record<string, boolean>>;
  notes: Record<Role, Record<string, string>>;
}): Topic[] {
  const common = (item: { id: string; directorSlug: string; traceId?: string; agentId: string }) => ({
    viewer: role, id: item.id, traceId: item.traceId, agentId: item.agentId, directorSlug: item.directorSlug,
    department: directorBySlug(item.directorSlug)?.name ?? item.directorSlug,
    note: state.notes[role][item.id] ?? "", assignment: state.assignments[item.id],
    reviewed: !!state.discussed[role][item.id],
    href: prompts[item.agentId]?.path ?? `/directors/${item.directorSlug}`,
  });

  return [
    ...visibleTo(role, brain.exceptions).map((e): Topic => ({
      ...common(e), section: "issues", title: e.title, detail: e.summary, severity: e.severity, systems: e.systems,
      task: prompts[e.agentId]?.task ?? "Check the source record and agree on a next step.",
    })),
    ...visibleTo(role, brain.missing).map((m): Topic => ({
      ...common(m), section: "requests", title: prompts[m.agentId]?.title ?? actorName(m.agentId),
      detail: m.text, systems: m.systems, task: prompts[m.agentId]?.task ?? m.ask,
    })),
    ...visibleTo(role, approvals).map((a): Topic => ({
      ...common(a), section: "decisions", title: a.title, detail: a.rationale, systems: a.system ? [a.system] : [],
      task: a.change, severity: a.risk, approval: a, href: "/approvals",
    })),
  ];
}

export function followUps(topics: Topic[]) {
  return topics.filter((t) => t.assignment).sort((a, b) =>
    Number(a.assignment!.done) - Number(b.assignment!.done) || a.assignment!.due.localeCompare(b.assignment!.due));
}
