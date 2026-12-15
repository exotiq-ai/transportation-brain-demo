"use client";
import { Page, RoleNotAllowed } from "@/components/layout/AppShell";
import { Card, Skeleton } from "@/components/ui";
import { pct } from "@/lib/format";
import { loadDashboard } from "@/lib/selectors";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useAuditStore } from "@/lib/store/audit";
import { useSession } from "@/lib/store/session";
import { listTools } from "@/lib/tools/registry";
import { useData } from "@/lib/useData";

// Not in the navigation. Shows the storyline numbers as computed through the tool layer.
export default function Debug() {
  const { data } = useData("dashboard", loadDashboard);
  const brain = useSession((s) => s.brain);
  const approvals = useApprovalsStore((s) => s.approvals.length);
  const events = useAuditStore((s) => s.events.length);
  const role=useSession(s=>s.role);
  if(role!=="ceo") return <RoleNotAllowed what="Debug"/>;
  if (!data) return <Page title="Debug: storyline numbers"><Skeleton className="h-64" /></Page>;
  const col = data.workforce.points.find((p) => p.hubId === "columbus" && p.weekOffset === 1);
  const rows: [string, string][] = [
    ["Fleet deadhead, last 7 days", pct(data.deadhead.fleet)],
    ...data.deadhead.hubs.map((h) => [`Deadhead: ${h.hub}`, pct(h.deadhead)] as [string, string]),
    ["Workforce 105, fleet next week", pct(data.workforce.fleetNext)], ["Workforce 105, Columbus next week", col ? pct(col.pct) : "n/a"],
    ["Cost per mile, month to date", `$${data.cost.mtd.cpm.toFixed(4)}`], ["Cost per mile, last month", `$${data.cost.last.cpm.toFixed(4)}`],
    ["Rate index, fleet", data.rateIndex.toFixed(2)], ["Premium lanes under market", String(data.lanes.filter((l) => l.underpriced).length)],
    ["On-time, last 7 days", pct(data.onTime.fleet, 2)], ["Lanes", String(data.lanes.length)], ["Exceptions", String(brain.exceptions.length)],
    ["Approvals", String(approvals)], ["Audit events", String(events)], ["Tools in catalog", String(listTools().length)],
  ];
  return (
    <Page title="Debug: storyline numbers" sub="Computed through callTool and lib/kpi. Same on every reload.">
      <Card className="max-w-xl"><table className="w-full text-sm"><tbody>{rows.map(([k, v]) => <tr key={k} className="border-b border-line last:border-0"><td className="px-3 py-1.5 text-ink-2">{k}</td><td className="px-3 py-1.5 text-right font-mono font-semibold" data-testid={`debug-${k}`}>{v}</td></tr>)}</tbody></table></Card>
    </Page>
  );
}
