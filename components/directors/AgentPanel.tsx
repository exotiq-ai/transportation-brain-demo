"use client";
import { Eye, Lock, PenLine, Timer } from "lucide-react";
import { SystemChip } from "@/components/shared/bits";
import { Sheet } from "@/components/ui";
import { agentById, directorBySlug } from "@/lib/config";
import { useAuditStore } from "@/lib/store/audit";
import { useSession } from "@/lib/store/session";
import { formatDateTime } from "@/lib/time";

export function useLastRun(agentId: string) {
  return useAuditStore((s) => {
    let last: string | undefined;
    for (const t of Object.values(s.traces)) if (t.actor === agentId && (!last || t.at > last)) last = t.at;
    return last;
  });
}

export function AgentPanel({ agentId, onClose }: { agentId: string | null; onClose: () => void }) {
  const agent = agentId ? agentById(agentId) : undefined;
  const traces = useAuditStore((s) => s.traces);
  const openTrace = useSession((s) => s.openTrace);
  const role = useSession((s) => s.role);
  const accessible = Object.values(traces).filter((t) => role === "ceo" || t.role === role);
  const direct = accessible.filter((t) => t.actor === agentId);
  const findings = (direct.length ? direct : accessible.filter((t) => t.actor === agent?.directorSlug + "_director"))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 3);
  return (
    <Sheet
      open={!!agent}
      onOpenChange={(v) => !v && onClose()}
      title={agent?.name ?? ""}
      description={agent ? `Agent under the ${directorBySlug(agent.directorSlug)?.name} director` : undefined}
      testId="agent-panel"
      width="max-w-md"
    >
      {agent && (
        <div className="space-y-5 px-5 py-5 text-sm text-ink-2">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted uppercase">
              <Eye aria-hidden className="h-3.5 w-3.5" />
              What it watches
            </div>
            <p className="mt-1">{agent.watches}</p>
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted uppercase">
              <Timer aria-hidden className="h-3.5 w-3.5" />
              How often it runs
            </div>
            <p className="mt-1">{agent.cadence}</p>
          </div>
          <div>
            <div className="text-[11px] font-semibold tracking-wide text-muted uppercase">Systems it reads</div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {agent.systems.map((s) => (
                <SystemChip key={s} id={s} />
              ))}
            </div>
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted uppercase">
              <PenLine aria-hidden className="h-3.5 w-3.5" />
              Can it write?
            </div>
            <p className="mt-1">{agent.canWrite ? agent.writeNote : "No. Read only."}</p>
            {agent.restricted && (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs">
                <Lock aria-hidden className="h-3.5 w-3.5" />
                Restricted data. CEO role only, department totals only.
              </p>
            )}
          </div>
          <div>
            <div className="text-[11px] font-semibold tracking-wide text-muted uppercase">
              {direct.length ? "Last findings" : "Department findings"}
            </div>
            {findings.length ? (
              <ul className="mt-1.5 space-y-2">
                {findings.map((f) => (
                  <li key={f.id}>
                    <button
                      type="button"
                      onClick={() => openTrace(f.id)}
                      className="w-full rounded-lg border border-line p-2.5 text-left hover:border-accent"
                    >
                      <div className="text-[11px] text-muted">
                        {formatDateTime(f.at)} · {f.trigger}
                      </div>
                      <p className="mt-0.5 line-clamp-3 text-[13px] text-ink-2">
                        {f.answer.replaceAll("**", "").split("\n")[0]}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-muted">
                No recorded runs in this session. Open the department workspace to inspect its latest records.
              </p>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}
