"use client";
import { ArrowUpRight, Check, CheckCircle2, ChevronRight, FileSearch, MessageSquareReply, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { SeverityBadge, SystemChip } from "@/components/shared/bits";
import { Button } from "@/components/ui";
import { decideApproval } from "@/lib/actions";
import { actorName } from "@/lib/config";
import { roleLabel } from "@/lib/permissions";
import { approvalLabel, type Topic } from "@/lib/review";
import { assign, discuss, logNoteEdit, owners, saveNote, toggleComplete } from "@/lib/store/review";
import { useSession } from "@/lib/store/session";
import { dayToDateStr, formatDate, formatDateTime } from "@/lib/time";
import type { Approval, ApprovalStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

function Decision({ a }: { a: Approval }) {
  const act = (status: ApprovalStatus) => {
    const message = decideApproval(a.id, status);
    if (message) toast(message);
  };
  if (a.status !== "pending") {
    return (
      <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs font-medium">
        <CheckCircle2 size={14} />{approvalLabel[a.status]} by {a.decidedBy}
        {a.decidedAt && <span className="text-muted"> · {formatDateTime(a.decidedAt)} ET</span>}
      </p>
    );
  }
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 max-md:[&>button]:grow">
      <Button size="sm" variant="good" onClick={() => act("approved")}><Check size={13} />Approve</Button>
      <Button size="sm" variant="danger" onClick={() => act("rejected")}><X size={13} />Reject</Button>
      <Button size="sm" onClick={() => act("changes_requested")}><MessageSquareReply size={13} />Request changes</Button>
    </div>
  );
}

function AssignmentEditor({ topic }: { topic: Topic }) {
  const { assignment, id } = topic;
  const options = owners[topic.directorSlug];
  const [owner, setOwner] = useState(assignment?.owner ?? options[0]);
  const [due, setDue] = useState(assignment?.due ?? dayToDateStr(topic.severity === "high" ? 0 : 7));
  const changed = assignment?.owner !== owner || assignment.due !== due;

  const commit = () => {
    if (!assign(id, owner, due)) {
      toast.error("Choose a valid owner and a date on or after the demo date.");
      return;
    }
    toast(`Follow-up ${assignment ? "updated" : "assigned"} locally. No notification was sent.`);
  };

  if (assignment?.done) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-good/20 bg-good-soft/50 p-3">
        <div>
          <p className="flex items-center gap-1 text-sm font-semibold text-good"><CheckCircle2 size={14} />Follow-up complete</p>
          <p className="mt-1 text-xs text-ink-2">{assignment.owner} · Due {formatDate(assignment.due + "T12:00:00Z")}</p>
        </div>
        <Button size="sm" onClick={() => toggleComplete(id)}><RotateCcw size={13} />Reopen</Button>
      </div>
    );
  }

  const input = "mt-1.5 h-11 w-full min-w-0 rounded-lg border border-line-strong bg-panel px-2 text-base font-medium text-ink md:h-9 md:text-[13px]";
  return (
    <div>
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Follow-up</h3>
        {assignment && <span className="text-xs font-medium text-accent">{changed ? "Unsaved changes" : "Assigned"}</span>}
      </div>
      <div className="flex flex-wrap items-end gap-2 max-md:[&>button]:w-full">
        <label className="min-w-36 flex-1 text-xs text-muted max-[374px]:basis-full">
          Owner
          <select aria-label="Follow-up owner" className={input} value={owner} onChange={(e) => setOwner(e.target.value)}>
            {options.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <label className="min-w-36 flex-1 text-xs text-muted max-[374px]:basis-full">
          Due date
          <input type="date" aria-label="Follow-up due date" className={input} min={dayToDateStr(0)}
            value={due} onChange={(e) => setDue(e.target.value)} />
        </label>
        {changed
          ? <Button disabled={!due || due < dayToDateStr(0)} data-testid="assign-follow-up" onClick={commit}>{assignment ? "Save changes" : "Assign"}</Button>
          : <Button onClick={() => toggleComplete(id)} data-testid="complete-follow-up"><Check size={14} />Complete</Button>}
      </div>
      {assignment && changed && (
        <button className="mt-2 text-xs font-medium text-accent" onClick={() => { setDue(assignment.due); setOwner(assignment.owner); }}>Discard changes</button>
      )}
    </div>
  );
}

export function TopicPanel({ topic, next, finished }: { topic: Topic; next: () => void; finished: boolean }) {
  const role = useSession((s) => s.role);
  const openTrace = useSession((s) => s.openTrace);
  const edited = useRef(false);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (panel.current?.closest('[role="dialog"]')) panel.current.parentElement?.scrollTo(0, 0);
  }, []);
  const { id, note, approval, traceId } = topic;
  const action = topic.reviewed ? "Next open item" : finished ? "Finish review" : "Review & next";
  return (
    <article ref={panel} key={id} id="review-detail" data-testid="review-detail" className="scroll-mt-4 max-md:[&_a]:min-h-11 max-md:[&_button]:min-h-11">
      <div className="border-b border-line p-4 xl:p-5">
        <div className="mb-2.5 flex flex-wrap items-center gap-2 text-[11px] font-medium text-muted">
          <span className="font-mono">{id}</span><span>·</span><span>{actorName(topic.agentId)}</span>
          {topic.severity && <SeverityBadge severity={topic.severity} suffix={approval ? "risk" : "priority"} />}
        </div>
        <h2 className="text-lg leading-snug font-semibold tracking-[-.025em] text-ink">{topic.title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-2 md:text-[13px]">{topic.detail}</p>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {topic.systems.map((system) => <SystemChip id={system} key={system} />)}
          {traceId && (
            <button onClick={() => openTrace(traceId)} className="inline-flex items-center gap-1 pl-1 text-xs font-medium text-accent hover:underline">
              <FileSearch size={13} />Evidence
            </button>
          )}
          <Link href={topic.href} className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
            {approval ? "Approvals" : topic.href === "/systems" ? "System map" : topic.department}<ArrowUpRight size={13} />
          </Link>
        </div>
        <div className="mt-4 rounded-lg bg-panel-2 px-3 py-2.5">
          <h3 className="text-[11px] font-semibold tracking-wide text-muted uppercase">{approval ? "Proposed change" : "Suggested next step"}</h3>
          <p className="mt-1 text-sm leading-relaxed text-ink md:text-[13px]">{topic.task}</p>
          {approval && <Decision a={approval} />}
        </div>
      </div>

      <div className="space-y-4 p-4 xl:p-5">
        <AssignmentEditor topic={topic} />
        <label className="block">
          <span className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-sm font-semibold">Decision notes</span>
            <span className="text-[11px] text-muted">{roleLabel(role)} only · {note ? "Saved in this session" : "Autosaves locally"}</span>
          </span>
          <textarea value={note} maxLength={800} aria-label="Decision notes" rows={3} data-testid="review-note"
            onChange={(e) => { edited.current = true; saveNote(role, id, e.target.value); }}
            onBlur={() => { if (edited.current) logNoteEdit(role, id); edited.current = false; }}
            placeholder="What did we decide? What should we verify next week?"
            className="block min-h-20 w-full resize-y rounded-lg border border-line-strong bg-panel px-3 py-2 text-base leading-relaxed placeholder:text-muted md:text-[13px]" />
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-panel px-4 py-2.5 max-md:sticky max-md:bottom-0 md:py-4 xl:px-5">
        <label className={cn("inline-flex min-h-11 cursor-pointer items-center gap-2 text-[13px] font-medium md:min-h-0 md:text-xs", topic.reviewed ? "text-good" : "text-ink-2")}>
          <input type="checkbox" checked={topic.reviewed} className="size-4 accent-accent md:size-3.5" onChange={(e) => discuss(id, e.target.checked)} />
          Discussed
        </label>
        {topic.reviewed && finished ? <span className="text-xs font-semibold text-good">All agenda items reviewed</span>
          : <Button onClick={next} variant="primary" data-testid="review-next">{action}<ChevronRight size={14} /></Button>}
      </div>
    </article>
  );
}
