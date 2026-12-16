"use client";

import { ArrowUpRight, Check, ChevronRight, FileSearch, MessageSquareReply, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Button, Sheet, Skeleton } from "@/components/ui";
import { describeLoad, DockPacket } from "@/components/directors/department/BorderPacket";
import { borderDesk } from "@/lib/departmentSelectors";
import { useData } from "@/lib/useData";
import { decideApproval } from "@/lib/actions";
import { useAuditStore } from "@/lib/store/audit";
import { useSession } from "@/lib/store/session";
import { formatDateTime } from "@/lib/time";
import type { Approval, ApprovalStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { approvalRows, decisions, riskLabel, type Request } from "./model";
import { scenarioFor } from "./scenarios";
import { ScenarioNote } from "./ScenarioNote";

type Decision = Exclude<ApprovalStatus, "pending">;

function decide(a: Approval, decision: Decision, done?: () => void) {
  const message = decideApproval(a.id, decision);
  if (message) {
    done?.();
    toast(message);
  }
}

export function Risk({ a }: { a: Approval }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium",
      a.risk === "high" ? "text-bad" : a.risk === "medium" ? "text-warn" : "text-muted")}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {riskLabel[a.risk]}<span className="sr-only"> risk</span>
    </span>
  );
}

export function DecisionState({ a }: { a: Approval }) {
  const scenario = scenarioFor(a);
  return (
    <span className={cn("text-xs font-medium", scenario ? "text-sim" : a.status === "approved" ? "text-good" : "text-ink-2")}>
      {decisions[a.status]}{a.decidedBy && ` by ${a.decidedBy}`}{scenario && " · Simulation"}
    </span>
  );
}

/** High-risk requests always open their supporting records before a decision. */
export function QuickActions({ row, open }: { row: Request; open: () => void }) {
  const { a } = row;
  if (a.status !== "pending") return <DecisionState a={a} />;
  if (a.risk === "high" || a.toolId === "borderconnect.submitManifest") {
    return (
      <button className="inline-flex min-h-8 items-center gap-1 px-1 text-xs font-semibold text-accent hover:underline"
        onClick={open} aria-haspopup="dialog">
        Review <ChevronRight aria-hidden size={14} />
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-1">
      {row.scenario ? (
        <button type="button" onClick={open} aria-label="Review scenario" title="Review scenario" aria-haspopup="dialog"
          className="grid size-8 place-items-center rounded-md border border-line text-accent hover:bg-accent-soft">
          <FileSearch aria-hidden size={15} />
        </button>
      ) : <button type="button" onClick={() => decide(a, "approved")} aria-label="Approve" title={`Approve ${a.id}`}
        className="grid size-8 place-items-center rounded-md border border-line text-good transition-colors hover:border-good/40 hover:bg-good-soft">
        <Check aria-hidden size={16} strokeWidth={2.2} />
      </button>}
      <button type="button" onClick={() => decide(a, "rejected")} aria-label="Reject" title={`Reject ${row.scenario ? "scenario " : ""}${a.id}`}
        className="grid size-8 place-items-center rounded-md border border-line text-muted transition-colors hover:border-bad/35 hover:bg-bad-soft hover:text-bad">
        <X aria-hidden size={15} />
      </button>
    </span>
  );
}

type Filing = {
  data?: Awaited<ReturnType<typeof borderDesk>>;
  match?: Awaited<ReturnType<typeof borderDesk>>["view"][number];
  matches: boolean;
};

function ManifestCheck({ data, match: current, matches }: Filing) {
  const trace = useSession(s => s.openTrace);
  if (!data) return <Skeleton className="h-24" />;
  if (!current) return <p className="text-warn">No matching dispatch record. Check this draft with the customs desk.</p>;
  const row = describeLoad(current);
  return (
    <section className="mt-3 space-y-2" aria-label="Dispatch and driver check">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Dispatch and driver check</h3>
        <button className="min-h-8 text-xs font-medium text-accent hover:underline max-lg:min-h-11" onClick={() => trace(data.traceId)}>Compare records</button>
      </div>
      <dl className="divide-y divide-line rounded-xl border border-line px-3.5 text-[13px]">
        {[
          ["Tractor", row.unitMatches ? `Unit ${row.unit} · Load matches` : "Check assignment"],
          ["Driver", row.vehicle?.driver ?? "Unavailable"],
          ["Delivery ETA", row.load ? `${formatDateTime(row.load.deliverAt)} ET` : "Unavailable"],
          ["Crossing", row.pair],
        ].map(([label, value]) => (
          <div key={label} className="flex justify-between gap-2 py-2">
            <dt className="text-muted">{label}</dt><dd className="text-right font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      {!matches && <p className="text-sm font-medium text-bad">Hold for review. The draft and current assignment need reconciliation.</p>}
      {row.packet && <DockPacket packet={row.packet} />}
    </section>
  );
}

function SupportingRecords({ row, filing }: { row: Request; filing?: Filing }) {
  const { evidence, traceId, link } = row;
  const openTrace = useSession(s => s.openTrace);
  return (
    <section>
      {evidence && (
        <>
          <h3 className="mb-2 text-sm font-semibold">{evidence.heading}</h3>
          <dl className="divide-y divide-line rounded-xl border border-line px-3.5">
            {evidence.lines.map((line, index) => (
              <div key={index} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3">
                <dt className="min-w-0 text-[13px] font-medium wrap-anywhere">{line.name}
                  {line.sub && <span className="mt-0.5 block text-xs font-normal text-muted">{line.sub}</span>}
                </dt>
                {line.value && <dd className="text-[13px] font-semibold">{line.value}</dd>}
              </div>
            ))}
          </dl>
          {evidence.note && <p className="mt-2 text-xs leading-relaxed text-muted">{evidence.note}</p>}
        </>
      )}
      {filing && <ManifestCheck {...filing} />}
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[13px] font-medium text-accent">
        {traceId ? (
          <button type="button" onClick={() => openTrace(traceId)} className="inline-flex min-h-11 items-center gap-1.5 hover:underline">
            <FileSearch size={15} aria-hidden /> View source records
          </button>
        ) : <span className="text-xs text-muted">No source records available</span>}
        {link && (
          <Link href={link.href} className="inline-flex min-h-11 items-center gap-1 hover:underline">
            {link.label} <ArrowUpRight aria-hidden size={14} />
          </Link>
        )}
      </div>
    </section>
  );
}

type ReviewProps = { row: Request; onClose: () => void };

export function DecisionSheet(props: ReviewProps) {
  const { a } = props.row;
  return a.toolId === "borderconnect.submitManifest" && a.status === "pending"
    ? <FilingSheet {...props} /> : <DetailSheet {...props} />;
}

function FilingSheet(props: ReviewProps) {
  const { data } = useData("desk:crossborder", borderDesk);
  const draft = props.row.a.args as { loadId: string; crossing: string };
  const match = data?.view.find(m => m.loadId === draft.loadId);
  const matches = !!match?.ready && !!match.vehicle?.driver && draft.crossing === match.crossing;
  return <DetailSheet {...props} filing={{ data, match, matches }} />;
}

function DetailSheet({ row, onClose, filing }: ReviewProps & { filing?: Filing }) {
  const traceOpen = useSession(s => s.traceOpen);
  const { a } = row;
  const pending = a.status === "pending";
  return (
    <Sheet open={!traceOpen} onOpenChange={open => { if (!open) onClose(); }} title={row.title}
      description={`${a.id} · ${row.department} · ${formatDateTime(a.createdAt)} ET`} testId="decision-sheet" width="max-w-[552px]">
      <div className="flex min-h-full flex-col">
        <div className="flex-1 space-y-4 p-4 lg:p-5">
          {row.scenario && <ScenarioNote scenario={row.scenario} />}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-panel-2 p-3.5">
            <div>
              <p className="text-[20px] leading-tight font-semibold tracking-tight">{row.impact}</p>
              <p className="mt-1 text-xs text-muted">{row.context}</p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs text-muted"><Risk a={a} /><span aria-hidden>risk</span></span>
          </div>
          {a.toolId === "borderconnect.submitManifest" ? (
            <p className="text-sm leading-relaxed text-ink-2">
              Compare the draft with dispatch and the assigned driver before the simulated crossing.
            </p>
          ) : <>
          <section>
            <h3 className="mb-1 text-sm font-semibold">{row.scenario ? "Rate scenario" : "Proposed change"}</h3>
            <p className="text-sm leading-relaxed text-ink-2 wrap-anywhere">
              {a.toolId === "mcleod.proposeRateChange" && row.evidence
                ? "Compare annual linehaul revenue at the modeled rates with the current contracts." : a.change}
            </p>
          </section>
          <section>
            <h3 className="mb-1 text-sm font-semibold">Why this came up</h3>
            <p className="text-sm leading-relaxed text-ink-2 wrap-anywhere">{a.rationale}</p>
          </section>
          </>}
          <SupportingRecords row={row} filing={filing} />
          <div className={cn("rounded-xl border px-3.5 py-3 text-[13px] leading-relaxed",
            a.risk === "high" ? "border-bad/20 bg-bad-soft text-bad" : "border-line text-ink-2")}>
            <h3 className="mb-0.5 font-semibold">What to check</h3>
            {row.caution}
          </div>
          <dl className="flex flex-wrap justify-between gap-3 text-[13px]">
            <div><dt className="text-xs text-muted">Requested by</dt><dd className="mt-1 font-medium">{row.owner}</dd></div>
            <div><dt className="text-xs text-muted">{row.scenario ? "Modeled system" : "Destination"}</dt><dd className="mt-1 font-medium">{row.source}</dd></div>
          </dl>
        </div>
        <div className="sticky bottom-0 border-t border-line bg-panel p-4 lg:px-5">
          {pending ? (
            <>
              <p className="mb-3 text-xs text-muted">{row.scenario ? `Simulation only. ${row.scenario.outcome}` : "Decisions stay in the simulation. Nothing is sent."}</p>
              <div className="flex flex-wrap items-center gap-2 max-lg:[&>button]:h-11 max-lg:[&>button]:flex-1 max-sm:[&>button]:px-2 max-sm:[&>button]:text-[13px]">
                <Button variant="primary" disabled={filing && !filing.matches} onClick={() => decide(a, "approved", onClose)}>
                  <Check size={15} aria-hidden />Approve
                </Button>
                <Button onClick={() => decide(a, "changes_requested", onClose)}>
                  <MessageSquareReply size={14} aria-hidden className="hidden sm:block" />
                  Request changes
                </Button>
                <Button variant="ghost" className="text-bad hover:bg-bad-soft lg:ml-auto" onClick={() => decide(a, "rejected", onClose)}>
                  <X size={15} aria-hidden className="hidden sm:block" />Reject
                </Button>
              </div>
            </>
          ) : (
            <>
              <DecisionState a={a} />
              <p className="mt-1 text-xs text-muted">Recorded {a.decidedAt && formatDateTime(a.decidedAt)} ET. Nothing was sent.</p>
            </>
          )}
        </div>
      </div>
    </Sheet>
  );
}

export function RequestCard({ row, open, dense = false, id }: {
  row: Request; open: () => void; dense?: boolean; id?: string;
}) {
  const { a } = row;
  return (
    <li id={id} data-testid={`approval-${a.id}`} data-status={a.status}
      className="group flex min-w-0 scroll-mt-3 flex-col rounded-xl border border-line bg-panel transition-colors target:border-accent target:ring-2 target:ring-accent-soft hover:border-line-strong">
      <button type="button" data-testid={`review-${a.id}`} onClick={open} aria-haspopup="dialog" className="flex flex-1 items-center gap-2 p-3 text-left focus-visible:-outline-offset-2 lg:p-3.5">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
            <Risk a={a} /> <span>{row.department}</span> <span className="ml-auto font-mono text-[11px]">{a.id}</span>
          </span>
          <span className="mt-1 block text-[15px] leading-snug font-semibold text-ink lg:mt-1.5">{row.title}</span>
          {(!dense || row.scenario) && (
            <span className="mt-1 block truncate text-xs text-muted">
              {row.scenario && <span className="font-medium text-sim">{row.scenario.label}</span>}
              {!dense && <>{row.scenario && " · "}{row.detail}</>}
            </span>
          )}
          <span className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[13px] lg:mt-1.5">
            <span className="font-medium text-ink-2">{row.impact}</span>
            <span className="text-xs text-muted">{row.context}</span>
          </span>
          {a.status !== "pending" && <span className="mt-1 block"><DecisionState a={a} /></span>}
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted group-hover:text-accent" />
      </button>
      {a.status === "pending" && (
        <div className="mx-3.5 hidden items-center justify-between gap-2 border-t border-line py-2 lg:flex">
          <button type="button" aria-haspopup="dialog" onClick={open} className="h-8 text-xs font-medium text-accent hover:underline">
            {row.scenario ? "Review scenario" : a.risk === "high" ? "View details" : "Review request"}
          </button>
          {row.scenario ? <span className="text-xs text-sim">{row.scenario.outcome}</span>
            : a.risk === "high" ? <span className="text-xs text-muted">Review required</span> : <QuickActions row={row} open={open} />}
        </div>
      )}
    </li>
  );
}

export function ApprovalCard({ a, compact }: { a: Approval; compact?: boolean }) {
  return <EmbeddedRequest a={a} dense={compact} />;
}

export function ApprovalSummary({ a }: { a: Approval }) {
  return <EmbeddedRequest a={a} summary />;
}

function EmbeddedRequest({ a, dense, summary }: { a: Approval; dense?: boolean; summary?: boolean }) {
  const [open, setOpen] = useState(false);
  const trace = useAuditStore(s => a.traceId ? s.traces[a.traceId] : undefined);
  const role = useSession(s => s.role);
  const row = approvalRows(role, [a], trace ? { [trace.id]: trace } : {})[0];
  if (!row) return null;
  return (
    <>
      {summary ? (
        <li data-testid={`approval-${a.id}`} data-status={a.status}>
          <button onClick={() => setOpen(true)} aria-haspopup="dialog"
            className="flex w-full items-center gap-3 py-3 text-left hover:text-accent">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{row.title}</span>
              <span className="mt-1 block text-xs text-muted">{row.impact} · {row.scenario?.label ?? row.context}</span>
            </span>
            <Risk a={a} /><ChevronRight className="size-4 text-muted" />
          </button>
        </li>
      ) : <RequestCard row={row} open={() => setOpen(true)} dense={dense} />}
      {open && <DecisionSheet row={row} onClose={() => setOpen(false)} />}
    </>
  );
}
