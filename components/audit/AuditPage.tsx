"use client";
import { ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { Page, RoleNotAllowed } from "@/components/layout/AppShell";
import { SimTag, SystemChip } from "@/components/shared/bits";
import { Card, Skeleton } from "@/components/ui";
import { actorName } from "@/lib/config";
import { roleLabel } from "@/lib/permissions";
import { useAuditStore } from "@/lib/store/audit";
import { useSession } from "@/lib/store/session";
import { formatTimeSec } from "@/lib/time";
import { cn } from "@/lib/utils";

const RESULT_CLS: Record<string, string> = {
  ok: "text-good",
  answered: "text-good",
  approved: "text-good",
  denied: "text-ink font-semibold",
  rejected: "text-bad",
  queued_for_approval: "text-accent",
  degraded: "text-warn",
  error: "text-bad",
  changes_requested: "text-warn",
};
const resultLabel = (r: string) => r.replaceAll("_", " ");

export function AuditPage() {
  const role = useSession((s) => s.role);
  const ready = useSession((s) => s.brain.ready);
  const openTrace = useSession((s) => s.openTrace);
  const events = useAuditStore((s) => s.events);
  const [actor, setActor] = useState("");
  const [system, setSystem] = useState("");
  const [result, setResult] = useState("");
  const [scope, setScope] = useState<"all" | "session">("all");
  const sorted = useMemo(
    () => [...events].sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id)),
    [events],
  );
  const uniq = (f: (e: (typeof events)[number]) => string | undefined) =>
    [...new Set(events.map(f).filter(Boolean) as string[])].sort();
  if (role !== "ceo") return <RoleNotAllowed what="The audit log" />;
  const rows = sorted.filter(
    (e) =>
      (!actor || e.actor === actor) &&
      (!system || e.system === system) &&
      (!result || e.result === result) &&
      (scope === "all" || e.session),
  );
  const select =
    "h-8 rounded-md border border-line-strong bg-panel px-2 text-xs text-ink min-w-0 max-w-full max-lg:h-11 max-lg:rounded-[10px] max-lg:text-sm";
  return (
    <Page title="Audit log" sub="Every simulated tool call, agent run, permission denial, and decision. Newest first.">
      <div className="mb-3 grid grid-cols-2 lg:flex lg:flex-wrap items-center gap-2">
        <select
          aria-label="Filter by actor"
          data-testid="audit-actor"
          className={select}
          value={actor}
          onChange={(e) => setActor(e.target.value)}
        >
          <option value="">All actors</option>
          {uniq((e) => e.actor).map((a) => (
            <option key={a} value={a}>
              {actorName(a)}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by system"
          className={select}
          value={system}
          onChange={(e) => setSystem(e.target.value)}
        >
          <option value="">All systems</option>
          {uniq((e) => e.system).map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by result"
          data-testid="audit-result"
          className={select}
          value={result}
          onChange={(e) => setResult(e.target.value)}
        >
          <option value="">All results</option>
          {uniq((e) => e.result).map((a) => (
            <option key={a} value={a}>
              {resultLabel(a)}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by time"
          className={select}
          value={scope}
          onChange={(e) => setScope(e.target.value as "all" | "session")}
        >
          <option value="all">All activity</option>
          <option value="session">This session</option>
        </select>
        <span data-testid="audit-count" className="col-span-2 lg:ml-auto text-xs text-muted">
          {rows.length} of {events.length} events
        </span>
      </div>
      {!ready ? (
        <Skeleton className="h-96" />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="audit-table w-full text-[13px]">
              <thead className="bg-panel-2 text-left text-xs text-muted max-lg:sr-only">
                <tr>
                  {["Time", "Actor", "Role", "Action", "System", "Result", ""].map((h) => (
                    <th key={h} className="px-3 py-2 font-medium whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody data-testid="audit-rows">
                {rows.slice(0, 400).map((e) => (
                  <tr
                    key={e.id}
                    tabIndex={e.traceId ? 0 : undefined}
                    onClick={() => e.traceId && openTrace(e.traceId)}
                    onKeyDown={(k) => {
                      if (e.traceId && (k.key === "Enter" || k.key === " ")) {
                        k.preventDefault();
                        openTrace(e.traceId);
                      }
                    }}
                    className={cn(
                      "border-t border-line",
                      e.traceId && "cursor-pointer hover:bg-panel-2",
                      e.session && "bg-accent-soft/40",
                    )}
                  >
                    <td className="px-3 py-1.5 whitespace-nowrap text-ink-2">{formatTimeSec(e.at)}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap font-medium text-ink">{actorName(e.actor)}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-ink-2">{roleLabel(e.role)}</td>
                    <td className="px-3 py-1.5 text-ink-2">
                      {e.action}
                      {e.toolId && <code className="ml-1.5 font-mono text-[11px] text-muted">{e.toolId}</code>}
                      {e.detail && <div className="text-[11px] text-muted">{e.detail}</div>}
                    </td>
                    <td className="px-3 py-1.5">{e.system && <SystemChip id={e.system} />}</td>
                    <td className={cn("px-3 py-1.5 whitespace-nowrap", RESULT_CLS[e.result] ?? "text-ink-2")}>
                      {resultLabel(e.result)}
                    </td>
                    <td className="px-3 py-1.5">
                      <SimTag className="max-lg:hidden" />
                      {e.traceId && (
                        <span className="inline-flex items-center gap-1 text-[13px] font-medium text-accent lg:hidden">
                          View trace
                          <ChevronRight aria-hidden size={14} />
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length === 0 && <p className="p-4 text-sm text-muted">No activity matches these filters.</p>}
          {rows.length > 400 && (
            <div className="border-t border-line px-3 py-2 text-xs text-muted">
              Showing the newest 400. Use the filters to narrow.
            </div>
          )}
        </Card>
      )}
    </Page>
  );
}
