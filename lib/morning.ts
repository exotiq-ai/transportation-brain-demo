import { matchManifests } from "@/lib/kpi/department";
import { config } from "@/lib/config";
import { activeProposal } from "@/lib/dispatch";
import { pct } from "@/lib/format";
import type { Network } from "@/lib/fleet";
import { quoteImpact, formatPace } from "@/lib/kpi/linehaul";
import { visibleTo, forMyDecision } from "@/lib/permissions";
import type { Dashboard } from "@/lib/selectors";
import type { Assignment } from "@/lib/store/review";
import { formatDateTime } from "@/lib/time";
import type { Role } from "@/lib/tools/types";
import type { Approval, Exception } from "@/lib/types";

type Quote = { laneId: string; proposedRate: number };

export type Call = {
  id: string;
  title: string;
  context: string;
  measure: string;
  note: string;
  href: string;
  tone: "bad" | "good" | "warn" | "normal";
  action: string;
  traceId?: string;
};
export type Finding = {
  flag: Exception;
  decision?: Approval;
  owner: string;
  task: string;
  destination: string;
  done: boolean;
  assignment?: Assignment;
};

// "High" on a local KPI is a threshold crossing. It doesn't, by itself,
// transfer decision rights from the director to the owner.
const work: Record<string, [string, string, string]> = {
  deadhead_analyst: [
    "VP Operations",
    "Check paired return freight before tomorrow’s dispatch.",
    "/directors/operations?tab=deadhead#kpis",
  ],
  capacity_planner: [
    "VP Operations",
    "Check spare capacity and confirm early returns with the shop.",
    "/directors/operations?tab=workforce#kpis",
  ],
  cost_per_mile: [
    "Finance director",
    "Separate diesel price changes from avoidable empty miles.",
    "/directors/finance",
  ],
  fuel_spend: [
    "Fuel desk",
    "Verify the two receipts with the hub manager. Keep the card active.",
    "/directors/finance",
  ],
  emanifest_prep: [
    "Customs lead",
    "Check the draft against the load and driver before release.",
    "/directors/crossborder",
  ],
  rate_index_monitor: [
    "Pricing director",
    "Check volume commitments and service history before renewal.",
    "/directors/pricing",
  ],
};
const url = (id: string) => "/approvals?review=" + encodeURIComponent(id);
const priority = (a: Approval) =>
  a.risk === "high" ? 0 : a.toolId === "mcleod.proposeRateChange" ? 1 : a.risk === "medium" ? 2 : 3;
export function morning(
  role: Role,
  flags: Exception[],
  approvals: Approval[],
  data: Dashboard,
  network: Network,
  assignments: Record<string, Assignment>,
) {
  const scoped = visibleTo(role, approvals);
  const pending = scoped.filter((a) => a.status === "pending");
  const gap = data.workforce.points
    .filter((p) => p.weekOffset === 1 && p.gapLoads > 0)
    .sort((a, b) => b.gapLoads - a.gapLoads)[0];
  const findings: Finding[] = visibleTo(role, flags).map((flag) => {
    const [owner, task, path] = work[flag.agentId] ?? [
      "Department lead",
      "Review the source records.",
      "/directors/" + flag.directorSlug,
    ];
    const capacity = flag.agentId === "capacity_planner" && gap ? activeProposal(scoped, gap) : undefined;
    const decision = capacity ?? scoped.find((a) => a.directorSlug === flag.directorSlug && a.traceId === flag.traceId);
    const assignment = (decision && assignments[decision.id]) ?? assignments[flag.id];
    const done = decision ? decision.status !== "pending" : !!assignment?.done;
    return {
      flag,
      decision,
      owner: assignment?.owner ?? owner,
      assignment,
      task,
      destination: decision?.status === "pending" ? url(decision.id) : path,
      done,
    };
  });
  const capacity = findings.find((item) => item.flag.agentId === "capacity_planner");
  const uncovered = !!gap && gap.capacityLoads < gap.demandLoads;
  const focus = pending
    .filter((a) => forMyDecision(role, a) || (uncovered && capacity?.decision?.id === a.id))
    .sort((a, b) => priority(a) - priority(b) || a.createdAt.localeCompare(b.createdAt));
  const calls: Call[] = focus.map((a) => {
    const base: Call = {
      id: a.id,
      href: url(a.id),
      traceId: a.traceId,
      title: a.title,
      context: a.rationale,
      measure: a.risk === "high" ? "High risk" : "Pending",
      note: a.risk === "high" ? "High risk" : a.id,
      tone: a.risk === "high" ? "bad" : "normal",
      action: "Review",
    };
    if (a.toolId === "borderconnect.submitManifest") {
      const { loadId, crossing } = a.args as { loadId: string; crossing: string };
      const u = network.units.find((v) => v.currentLoadId === loadId);
      const match =
        u?.manifest &&
        u.load &&
        u.driver &&
        u.manifest.loadId === loadId &&
        u.manifest.crossing === crossing &&
        matchManifests([u.manifest], [u.load], [u])[0].ready;
      return {
        ...base,
        title: match ? "File " + loadId + " at " + crossing + "?" : "Hold " + loadId + " for verification",
        measure: "High risk",
        tone: "bad",
        action: "Check draft",
        note: "BorderConnect · Unconfirmed",
        context: match
          ? "Unit " +
            u.unit +
            " · " +
            u.load!.customer +
            ". Verify the driver and load before filing. Delivery ETA " +
            formatDateTime(u.load!.deliverAt) +
            " ET."
          : "Dispatch and filing records need reconciliation. Confirm the load and crossing before any release.",
      };
    }
    if (a.toolId === "mcleod.proposeRateChange") {
      const changes = (a.args as { changes: Quote[] }).changes;
      const q = quoteImpact(data.quoteBasis, changes, a.retainedPct);
      if (q)
        return {
          ...base,
          title: "Reprice " + changes.length + (changes.length === 1 ? " contract lane?" : " contract lanes?"),
          measure: (q.delta > 0 ? "+" : "") + formatPace(q.delta) + "/yr",
          tone: q.delta > 0 ? "good" : "warn",
          note: a.risk === "high" ? "Sample DAT · High risk" : "Pricing · Sample DAT",
          context: a.seeded
            ? "Both lanes exceed 98% on time. The estimate assumes full volume. Keep " +
              pct(q.retention) +
              " of current freight to break even on revenue."
            : a.rationale,
          action: "Review rates",
        };
    }
    if (a.toolId === "mcleod.reassignLoad") {
      const worst = [...data.deadhead.hubs].sort((a, b) => b.deadhead - a.deadhead)[0];
      return {
        ...base,
        note: a.risk === "high" ? "Dispatch · High risk" : "Dispatch",
        measure: worst ? pct(worst.deadhead) + " empty" : "Pending",
        tone: "warn",
        context: (a.args as { plan?: string }).plan ?? a.change,
        action: "Check swaps",
      };
    }
    return base;
  });
  // This is a planning task until a real transfer is proposed. Never show both.
  if (
    gap &&
    capacity &&
    !capacity.decision &&
    !capacity.done &&
    (role === "vp_operations" || gap.capacityLoads < gap.demandLoads)
  ) {
    const short = gap.demandLoads - gap.capacityLoads;
    calls.push({
      id: capacity.flag.id,
      traceId: capacity.flag.traceId,
      title: "Balance " + gap.hub + " capacity",
      measure: gap.gapLoads + " to target",
      tone: short > 0 ? "bad" : "warn",
      href: capacity.destination,
      note: "Workforce 105",
      action: "Model transfers",
      context:
        gap.capacityLoads +
        " slots for " +
        gap.demandLoads +
        " contracted loads next week. " +
        (short > 0 ? short + " loads uncovered." : "Demand is covered.") +
        " Add " +
        gap.gapLoads +
        " slots to reach " +
        config.kpis.workforce105.target +
        "%.",
    });
  }
  return { calls, findings, pending };
}
