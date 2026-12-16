"use client";
import { ArrowDown, Workflow, CheckCircle2, ChevronRight, CircleSlash, Clock, Hand, ShieldCheck, TriangleAlert, UserRound } from "lucide-react";
import { AnswerTableView, DeniedCard, RichText, SimTag, SystemChip } from "@/components/shared/bits";
import { Sheet } from "@/components/ui";
import { actorName, systemById } from "@/lib/config";
import { roleLabel } from "@/lib/permissions";
import { useAuditStore } from "@/lib/store/audit";
import { useSession } from "@/lib/store/session";
import { getTool } from "@/lib/tools/registry";
import type { ToolResult, ToolStatus } from "@/lib/tools/types";
import { formatDateTime } from "@/lib/time";
import type { Trace } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Keeps result previews readable: long lists are cut to three items. */
function preview(v: unknown, depth = 0): unknown {
  if (Array.isArray(v)) {
    const head = v.slice(0, 3).map((x) => preview(x, depth + 1));
    return v.length > 3 ? [...head, `... ${v.length - 3} more`] : head;
  }
  if (v && typeof v === "object") {
    if (depth > 3) return "{...}";
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, preview(x, depth + 1)]));
  }
  if (typeof v === "number" && !Number.isInteger(v)) return Math.round(v * 1000) / 1000;
  return v;
}

const STATUS: Record<ToolStatus, { label: string; cls: string; Icon: typeof CheckCircle2 }> = {
  ok: { label: "Sample returned", cls: "bg-good-soft text-good", Icon: CheckCircle2 },
  denied: { label: "Denied", cls: "bg-panel-2 text-ink border border-line-strong", Icon: CircleSlash },
  queued_for_approval: { label: "Held for approval", cls: "bg-accent-soft text-accent", Icon: Hand },
  degraded: { label: "Limited data", cls: "bg-warn-soft text-warn", Icon: TriangleAlert },
  error: { label: "Error", cls: "bg-bad-soft text-bad", Icon: TriangleAlert },
};

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="grid grid-cols-[28px_minmax(0,1fr)] gap-3 max-md:gap-2 max-md:grid-cols-[24px_minmax(0,1fr)]">
      <div className="flex flex-col items-center">
        <div className="flex h-7 w-7 max-md:size-6 shrink-0 items-center justify-center rounded-full border border-line-strong bg-panel-2 text-xs font-semibold text-ink-2">{n}</div>
        <div className="mt-1 w-px flex-1 bg-line" />
      </div>
      <div className="min-w-0 pb-5">
        <h3 className="pt-1 text-xs font-semibold tracking-wide text-muted uppercase">{title}</h3>
        <div className="mt-2">{children}</div>
      </div>
    </section>
  );
}

function CallCard({ call, index }: { call: ToolResult<unknown>; index: number }) {
  const tool = getTool(call.toolId);
  const st = STATUS[call.status];
  const note = systemById(call.system)?.note;
  return (
    <li data-testid="trace-call" className="rounded-lg border border-line bg-panel">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <span className="text-[11px] font-semibold text-muted">{index + 1}</span>
        <SystemChip id={call.system} />
        <code className="font-mono text-xs font-semibold text-ink wrap-anywhere max-md:order-3 max-md:w-full">{call.toolId}</code>
        <span className="ml-auto flex items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] text-muted" title="Simulated latency"><Clock aria-hidden className="h-3 w-3" />{call.latencyMs} ms</span>
          <SimTag className="max-md:hidden" />
        </span>
      </div>
      <div className="space-y-2 px-3 py-2.5 max-md:[&_.text-xs]:text-[13px]">
        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-2">
          <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold", st.cls)}><st.Icon aria-hidden className="h-3 w-3" />{st.label}</span>
          <span>{tool?.label}</span>
          <span className="text-muted">· {tool?.access === "write" ? "write" : "read"} · {tool?.sensitivity === "restricted" ? "restricted" : "normal"} data</span>
        </div>
        {(note || tool) && <p className="text-xs text-muted">{note ?? tool?.description}</p>}
        {call.message && call.status !== "denied" && <p className="rounded-md bg-panel-2 px-2.5 py-1.5 text-xs text-ink-2">{call.message}</p>}
        {call.status !== "denied" && (
          <div>
            <div className="text-[11px] font-medium text-muted">Arguments</div>
            <pre className="mt-0.5 whitespace-pre-wrap wrap-anywhere rounded-md bg-panel-2 px-2.5 py-1.5 font-mono text-[11px] text-ink-2">{JSON.stringify(call.args ?? {})}</pre>
          </div>
        )}
        {call.status !== "denied" && call.data !== undefined && (
          <details className="group">
            <summary className="flex list-none items-center gap-1 text-[11px] max-md:text-[13px] max-md:min-h-10 font-medium text-accent">
              <ChevronRight aria-hidden className="h-3 w-3 transition-transform group-open:rotate-90" />Result preview
            </summary>
            <pre className="mt-1 max-h-64 overflow-auto rounded-md bg-panel-2 px-2.5 py-1.5 font-mono text-[11px] leading-relaxed text-ink-2">{JSON.stringify(preview(call.data), null, 2)}</pre>
          </details>
        )}
      </div>
    </li>
  );
}

function PermissionList({ trace }: { trace: Trace }) {
  const seen = new Set<string>();
  const rows = trace.calls.filter((c) => (seen.has(c.toolId) ? false : (seen.add(c.toolId), true)));
  if (!rows.length) return <p className="text-sm text-ink-2">No source system was called, so there was nothing to check.</p>;
  return (
    <ul className="space-y-1.5">
      {rows.map((c) => {
        const tool = getTool(c.toolId);
        const required = c.system === "contpaqi" ? "the Payroll role" : tool?.allowedRoles.map(roleLabel).join(" or ");
        const denied = c.status === "denied";
        const held = c.status === "queued_for_approval";
        return (
          <li key={c.callId} className="flex items-start gap-2 text-[13px] text-ink-2">
            {denied ? <CircleSlash aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink" /> : held ? <Hand aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" /> : <ShieldCheck aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-good" />}
            <span>
              <code className="font-mono text-xs text-ink">{c.toolId}</code>{" "}
              {denied ? <><strong className="text-ink">denied</strong> for {roleLabel(trace.role)}.{required && <> Requires {required}.</>}</>
                : held ? <>requested by {roleLabel(trace.role)}. <strong className="text-ink">Held for review.</strong></>
                : <>allowed for {roleLabel(trace.role)}{tool?.sensitivity === "restricted" ? " (restricted data)" : ""}.</>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function TraceDrawer() {
  const id = useSession((s) => s.traceOpen);
  const openTrace = useSession((s) => s.openTrace);
  const role = useSession(s => s.role);
  const requested = useAuditStore((s) => (id ? s.traces[id] : undefined));
  const trace = requested?.calls.every(call =>
    call.status === "denied" || getTool(call.toolId)?.allowedRoles.includes(role)
  ) ? requested : undefined;
  const byId = new Map(trace?.calls.map((c) => [c.callId, c]));
  const ms = trace?.calls.reduce((a, c) => a + c.latencyMs, 0) ?? 0;
  return (
    <Sheet open={!!trace} onOpenChange={(v) => !v && openTrace(null)} title="Sources and permissions" testId="trace-drawer" width="max-w-2xl"
      description={trace ? `${actorName(trace.actor)} · ${formatDateTime(trace.at)} · ${trace.calls.length} tool call${trace.calls.length === 1 ? "" : "s"} · ${(ms / 1000).toFixed(1)}s simulated` : undefined}>
      {trace && (
        <div className="p-5 max-md:px-3.5 max-md:py-4 wrap-anywhere">
          <div className="mb-5 flex items-center justify-between rounded-lg border border-sim/30 bg-sim-soft px-3 py-2 text-xs text-sim">
            <span>No live systems were accessed.</span><SimTag />
          </div>
          <Step n={1} title="Question or trigger">
            <p className="text-sm font-medium text-ink">{trace.trigger}</p>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted"><Workflow aria-hidden className="h-3.5 w-3.5" />Handled by {actorName(trace.actor)}</p>
          </Step>
          <Step n={2} title="Access level">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-panel-2 px-2.5 py-1 text-xs font-semibold text-ink"><UserRound aria-hidden className="h-3.5 w-3.5" />{roleLabel(trace.role)}</span>
            <p className="mt-1.5 text-xs text-muted">The gateway checks this role before each call.</p>
          </Step>
          <Step n={3} title={`Tool calls (${trace.calls.length})`}>
            {trace.sentences ? (
              <ol className="space-y-4">
                {trace.sentences.map((s, i) => (
                  <li key={i}>
                    <p className="rounded-md border-l-2 border-accent bg-accent-soft px-3 py-2 text-[13px] text-ink">{s.text}</p>
                    {s.callIds.length ? (
                      <>
                        <div className="my-1.5 flex items-center gap-1 pl-3 text-[11px] text-muted"><ArrowDown aria-hidden className="h-3 w-3" />built from {s.callIds.length} tool call{s.callIds.length === 1 ? "" : "s"}</div>
                        <ul className="space-y-2">{s.callIds.map((cid, j) => byId.get(cid) && <CallCard key={cid} call={byId.get(cid)!} index={j} />)}</ul>
                      </>
                    ) : <p className="mt-1.5 pl-3 text-[11px] text-muted">Built from the approvals queue. No source system was called.</p>}
                  </li>
                ))}
              </ol>
            ) : trace.calls.length ? (
              <ul className="space-y-2">{trace.calls.map((c, i) => <CallCard key={c.callId} call={c} index={i} />)}</ul>
            ) : <p className="text-sm text-ink-2">None. This answer did not need a source system.</p>}
          </Step>
          <Step n={4} title="Permission checks"><PermissionList trace={trace} /></Step>
          <Step n={5} title="Reasoning"><p className="text-sm leading-relaxed text-ink-2">{trace.reasoning}</p></Step>
          <Step n={6} title="Final answer">
            <div className="space-y-3 rounded-lg border border-line bg-panel-2 p-3.5">
              <RichText text={trace.answer} />
              {trace.denied && <DeniedCard denied={trace.denied} />}
              {!trace.denied && trace.table && <AnswerTableView table={trace.table} />}
            </div>
          </Step>
        </div>
      )}
    </Sheet>
  );
}
