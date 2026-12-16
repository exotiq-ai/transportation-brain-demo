"use client";
import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  ChartNoAxesCombined,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  Container,
  FileSearch,
  ShieldCheck,
  Truck,
  Wrench,
} from "lucide-react";
import { Card, Sheet, Skeleton } from "@/components/ui";
import { SystemChip } from "@/components/shared/bits";
import { actorName, config } from "@/lib/config";
import { approvalLabel } from "@/lib/review";
import { type Finding, type morning } from "@/lib/morning";
import { useSession } from "@/lib/store/session";
import { cn } from "@/lib/utils";

type Summary = ReturnType<typeof morning>;
const icons = [Truck, ChartNoAxesCombined, Wrench, ShieldCheck, CircleDollarSign, Container];
const departments = [
  ["operations", "Operations"],
  ["pricing", "Pricing"],
  ["maintenance", "Maintenance"],
  ["safety", "Safety"],
  ["finance", "Finance"],
  ["crossborder", "Cross-border"],
];

function Overnight({ findings, close }: { findings: Finding[]; close: () => void }) {
  const openTrace = useSession((s) => s.openTrace);
  const [all, setAll] = useState(false);
  const list = all ? findings : findings.filter((f) => !f.done);
  return (
    <div className="px-4 pb-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-3 text-xs text-muted">
        <span>
          {list.length} of {findings.length} findings
        </span>
        <label className="flex cursor-pointer items-center gap-2 py-2">
          <input
            type="checkbox"
            className="size-4 accent-accent"
            checked={all}
            onChange={(e) => setAll(e.target.checked)}
          />{" "}
          Include reviewed
        </label>
      </div>
      {!list.length && <p className="py-6 text-sm text-muted">All findings have been reviewed.</p>}
      <ul className="divide-y divide-line" data-testid="overnight-list">
        {list.map(({ flag: f, owner, decision, task, destination, done, assignment }) => (
          <li key={f.id} data-testid={"exception-" + f.id} className="py-4">
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-medium text-muted">
              <span>
                {owner}
                {assignment ? " · Due " + assignment.due : ""}
              </span>
              <span className={cn(decision?.status === "pending" && "text-accent")}>
                {decision ? decision.id + " · " + approvalLabel[decision.status] : done ? "Completed" : "Follow-up"}
              </span>
            </div>
            <h3 className="mt-2 text-[15px] font-semibold tracking-tight">{f.title}</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{f.summary}</p>
            <p className="mt-2 text-[13px] font-medium">
              {done ? "Reviewed in this session. The original finding remains in the audit history." : task}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted">
              {actorName(f.agentId)}
              {f.systems.map((id) => (
                <SystemChip key={id} id={id} />
              ))}
            </div>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 pt-1 text-xs font-semibold">
              <Link
                href={destination}
                onClick={close}
                className="inline-flex min-h-9 items-center gap-1 text-accent hover:underline"
              >
                {decision && !done ? "Review decision" : "Open workspace"} <ArrowRight size={14} />
              </Link>
              <button
                type="button"
                onClick={() => {
                  close();
                  openTrace(f.traceId);
                }}
                className="inline-flex min-h-9 items-center gap-1.5 text-ink-2 hover:text-accent"
              >
                <FileSearch size={15} />
                Source records
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
export function DecisionBrief({ summary }: { summary?: Summary }) {
  const [details, setDetails] = useState(false);
  const role = useSession((s) => s.role);
  const calls = summary?.calls ?? [];
  const ceo = role === "ceo";
  return (
    <Card
      data-demo="brief-card"
      data-testid="brief-card"
      className="flex min-w-0 flex-col overflow-hidden max-md:-order-1 md:min-h-[398px]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5 xl:px-5">
        <h2 className="flex items-center gap-2 text-[16px] font-semibold tracking-tight">
          {ceo
            ? calls.length
              ? calls.length + (calls.length === 1 ? " decision for you" : " decisions for you")
              : "Your decisions"
            : "Operations priorities"}
        </h2>
        <span className="text-[11px] font-medium text-muted">{config.clock.briefGeneratedAt} ET</span>
      </div>
      {!summary ? (
        <Skeleton className="m-3 h-56" />
      ) : calls.length ? (
        <ul data-testid="exceptions" className="grid flex-1 divide-y divide-line">
          {calls.map((item) => (
            <li
              key={item.id}
              className="group flex flex-col justify-center transition-colors hover:bg-panel-2"
              data-testid={"focus-" + item.id}
            >
              <Link href={item.href} className="flex grow flex-col justify-center gap-1.5 px-4 py-3.5 xl:px-5">
                <div className="flex items-baseline justify-between gap-1 text-xs font-semibold">
                  <span className="text-muted">{item.note}</span>
                  <span
                    className={cn(
                      item.tone === "bad"
                        ? "text-bad"
                        : item.tone === "warn"
                          ? "text-warn"
                          : item.tone === "good"
                            ? "text-good"
                            : "text-ink-2",
                      "text-[13px] tabular-nums",
                    )}
                  >
                    {item.measure}
                  </span>
                </div>
                <h3 className="text-[16px] leading-tight font-semibold tracking-[-.025em] text-ink">{item.title}</h3>
                <p className="text-[13px] leading-[1.43] text-ink-2">{item.context}</p>
                <div className="mt-1 flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-accent">
                    {item.action}
                    <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                  {item.id.startsWith("APR-") && <span className="font-mono text-[11px] text-muted">{item.id}</span>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-1 flex-col justify-center gap-2 px-5 py-6">
          <CheckCircle2 className="size-5 text-good" />
          <h3 className="text-base font-semibold">No decisions waiting</h3>
          <p className="text-sm text-muted">
            Reviewed items stay in Approvals. Open the overnight report for department follow-ups.
          </p>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-1 border-t border-line px-4 py-1 text-xs font-medium xl:px-5">
        <button
          type="button"
          disabled={!summary}
          onClick={() => setDetails(true)}
          className="inline-flex min-h-10 items-center gap-1.5 text-ink-2 hover:text-accent"
        >
          <FileSearch className="size-4" />
          Overnight report
        </button>
        <Link href="/approvals" className="inline-flex min-h-10 items-center gap-1 text-accent hover:underline">
          All approvals{summary ? " (" + summary.pending.length + ")" : ""}
          <ChevronRight size={14} />
        </Link>
      </div>
      <Sheet
        open={details}
        onOpenChange={setDetails}
        title="Overnight report"
        description={"Findings at " + config.clock.briefGeneratedAt + " ET · Decisions updated in this session"}
        testId="overnight-report"
      >
        {summary && <Overnight key={role} findings={summary.findings} close={() => setDetails(false)} />}
      </Sheet>
    </Card>
  );
}

export function Directors({ summary }: { summary: Summary }) {
  return (
    <section className="mt-7 border-t border-line-strong pt-5" aria-labelledby="dir-h">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="dir-h" className="text-xl font-semibold tracking-[-.035em]">
          Directors
        </h2>
        <Link
          href="/directors"
          className="flex min-h-8 items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
        >
          Directors &amp; agents <ArrowRight size={14} />
        </Link>
      </div>
      <div
        data-testid="director-strip"
        className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-line bg-line md:grid-cols-2 xl:grid-cols-3"
      >
        {departments.map(([slug, name], i) => {
          const open = summary.findings.filter((f) => f.flag.directorSlug === slug && !f.done);
          const Icon = icons[i];
          return (
            <Link
              key={slug}
              href={"/directors/" + slug}
              data-demo={slug === "operations" ? "exception-top" : undefined}
              className="group flex min-w-0 items-center gap-3 bg-panel px-4 py-4 transition-colors hover:bg-panel-2"
            >
              <Icon className="size-[19px] shrink-0 text-muted group-hover:text-accent" strokeWidth={1.65} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{name}</span>
                <span className="mt-1 block truncate text-xs text-muted">
                  {open.length
                    ? open.map((row) => row.flag.kpi.replace("Deadhead %", "Empty miles")).join(" · ")
                    : "No open flags"}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted group-hover:text-accent" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
