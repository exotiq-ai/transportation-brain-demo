"use client";
import { useState } from "react";
import { useCompact } from "@/components/shared/useCompact";
import { ChevronRight, Check, FileSearch, MessageSquareReply, X } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { SeverityBadge, SystemChip } from "@/components/shared/bits";
import { Button, Sheet, Tag } from "@/components/ui";
import { decideApproval } from "@/lib/actions";
import { actorName, directorBySlug } from "@/lib/config";
import { t } from "@/lib/i18n/en";
import { useSession } from "@/lib/store/session";
import { formatDateTime } from "@/lib/time";
import type { Approval, ApprovalStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const DECIDED: Record<Exclude<ApprovalStatus, "pending">, { label: string; cls: string }> = {
  approved: { label: "Approved", cls: "bg-good-soft text-good" },
  rejected: { label: "Rejected", cls: "bg-bad-soft text-bad" },
  changes_requested: { label: "Changes requested", cls: "bg-warn-soft text-warn" },
};

export function ApprovalCard({ a, compact }: { a: Approval; compact?: boolean }) {
  const phone = useCompact("(max-width: 1023px)");
  const [open, setOpen] = useState(
    () => !compact && a.status === "pending" && typeof window !== "undefined" && location.hash.endsWith("#" + a.id),
  );
  return (
    <li
      id={compact ? undefined : a.id}
      data-testid={`approval-${a.id}`}
      data-status={a.status}
      className={cn(
        "rounded-xl border border-line bg-panel",
        compact ? "lg:p-3.5" : "scroll-mt-3 lg:p-4 target:border-accent target:ring-2 target:ring-accent-soft",
      )}
    >
      {phone ? (
        <>
          <button
            className="flex w-full items-center gap-2 p-4 text-left"
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
          >
            <span className="min-w-0 flex-1 space-y-1.5">
              <span className="flex items-center gap-2 flex-wrap">
                {a.status === "pending" ? (
                  <SeverityBadge severity={a.risk} suffix="risk" />
                ) : (
                  <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", DECIDED[a.status].cls)}>
                    {DECIDED[a.status].label}
                  </span>
                )}
                {a.system && <SystemChip id={a.system} />}
              </span>
              <span className="block text-[15px] font-semibold leading-snug text-ink">{a.title}</span>
              <span className="line-clamp-2 text-[13px] text-muted">{a.rationale}</span>
            </span>
            <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
          </button>
          <Sheet
            open={open}
            onOpenChange={setOpen}
            title={a.status === "pending" ? "Review request" : "Decision details"}
            testId="decision-sheet"
          >
            <div className="p-4">
              <Decision a={a} onAct={() => setOpen(false)} />
            </div>
          </Sheet>
        </>
      ) : (
        <Decision a={a} compact={compact} />
      )}
    </li>
  );
}

function Decision({ a, compact, onAct }: { a: Approval; compact?: boolean; onAct?: () => void }) {
  const openTrace = useSession((s) => s.openTrace);
  const act = (status: ApprovalStatus) => {
    const msg = decideApproval(a.id, status);
    if (msg) {
      onAct?.();
      toast(msg);
    }
  };
  const pending = a.status === "pending";
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
            <span className="font-mono">{a.id}</span>
            <SeverityBadge severity={a.risk} suffix="risk" />
            {a.system ? <SystemChip id={a.system} /> : <Tag>No system. A note to a person.</Tag>}
          </div>
          <h3 className="mt-1 text-sm font-semibold text-ink max-lg:mt-3 max-lg:text-[17px]">{a.title}</h3>
        </div>
        {!pending && (
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-semibold",
              DECIDED[a.status as keyof typeof DECIDED].cls,
            )}
          >
            {DECIDED[a.status as keyof typeof DECIDED].label}
            {a.decidedBy ? ` by ${a.decidedBy}` : ""}
          </span>
        )}
      </div>
      {compact ? (
        <p className="mt-1.5 line-clamp-2 text-[13px] text-ink-2">{a.rationale}</p>
      ) : (
        <dl className="mt-3 grid gap-x-6 gap-y-2 text-[13px] text-ink-2 max-lg:text-[15px] max-lg:gap-y-3 lg:grid-cols-2">
          <div>
            <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">What it would change</dt>
            <dd className="mt-0.5">{a.change}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">Why</dt>
            <dd className="mt-0.5">{a.rationale}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">Requested by</dt>
            <dd className="mt-0.5">
              {actorName(a.agentId)}, {directorBySlug(a.directorSlug)?.name} · {formatDateTime(a.createdAt)}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">Evidence</dt>
            <dd className="mt-0.5">
              {a.traceId ? (
                <button
                  type="button"
                  onClick={() => openTrace(a.traceId!)}
                  className="inline-flex max-lg:min-h-11 items-center gap-1 font-medium text-accent hover:underline"
                >
                  <FileSearch aria-hidden className="h-3.5 w-3.5" />
                  View source records
                </button>
              ) : (
                "None attached."
              )}
            </dd>
          </div>
        </dl>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2 max-lg:grid max-lg:grid-cols-2 max-lg:[&>button]:h-11 max-lg:[&>button]:text-sm max-lg:[&>button:nth-child(3)]:col-span-2 max-lg:[&>span]:col-span-2">
        {pending ? (
          <>
            <Button size="sm" variant="good" onClick={() => act("approved")}>
              <Check aria-hidden className="h-3.5 w-3.5" />
              {t.actions.approve}
            </Button>
            <Button size="sm" variant="danger" onClick={() => act("rejected")}>
              <X aria-hidden className="h-3.5 w-3.5" />
              {t.actions.reject}
            </Button>
            {compact ? (
              <Link
                href={"/approvals#" + a.id}
                className="inline-flex h-7 items-center rounded-md border border-line-strong px-2.5 text-xs font-medium hover:bg-panel-2"
              >
                {t.actions.open}
              </Link>
            ) : (
              <Button size="sm" onClick={() => act("changes_requested")}>
                <MessageSquareReply aria-hidden className="h-3.5 w-3.5" />
                {t.actions.requestChanges}
              </Button>
            )}
            <span className="text-[11px] text-muted">Nothing is sent either way.</span>
          </>
        ) : (
          <span className="text-[11px] text-muted">
            Decision recorded {a.decidedAt ? formatDateTime(a.decidedAt) : ""}. Nothing was sent to any system.
          </span>
        )}
      </div>
    </>
  );
}
