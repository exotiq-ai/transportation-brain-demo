"use client";
import {
  ArrowUpRight, CalendarDays, Check, CheckCircle2, ChevronRight, Circle, ClipboardList,
  Download, FileText, ListChecks, NotebookPen,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Page } from "@/components/layout/AppShell";
import { TopicPanel } from "@/components/review/TopicPanel";
import { Sparkline, statusColorVar } from "@/components/shared/bits";
import { Button, Card, Skeleton } from "@/components/ui";
import { roleLabel } from "@/lib/permissions";
import { agenda, approvalLabel, followUps, sections, type Section, type Topic } from "@/lib/review";
import { downloadBrief } from "@/lib/reviewBrief";
import { loadDashboard, type Dashboard } from "@/lib/selectors";
import { useApprovalsStore } from "@/lib/store/approvals";
import { discuss, useReview } from "@/lib/store/review";
import { useSession } from "@/lib/store/session";
import { DEMO_NOW, dayToDateStr, formatDate, formatLongDate } from "@/lib/time";
import type { Role } from "@/lib/tools/types";
import { useData } from "@/lib/useData";
import { cn } from "@/lib/utils";

const entries = Object.keys(sections) as Section[];

function Performance({ data, role }: { data: Dashboard; role: Role }) {
  const metrics = data.tiles.filter((t) => role === "ceo" || t.id !== "rateIndex");
  return (
    <Card className={cn("mb-5 grid grid-cols-1 overflow-hidden", role === "ceo" ? "md:grid-cols-5" : "md:grid-cols-4")}>
      {metrics.map((t) => (
        <Link key={t.id} href={t.href} className="group grid grid-cols-[1.4fr_1fr_1fr] items-center gap-x-1 border-b border-line px-3 py-2.5 transition-colors last:border-r-0 last:border-b-0 hover:bg-panel-2 md:block md:border-r md:border-b-0 md:py-3.5 xl:px-4">
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-ink-2 group-hover:text-accent">
            {t.label}<ArrowUpRight size={13} className="hidden text-muted group-hover:text-accent md:block" />
          </div>
          <div className="flex items-center justify-between gap-3 md:mt-1.5">
            <span className="text-lg font-semibold tracking-tight md:text-[22px]">{t.display}</span>
            <div className="hidden xl:block"><Sparkline values={t.series} width={70} height={26} color={statusColorVar(t.status)} /></div>
          </div>
          <p className="text-right text-[11px] text-muted md:mt-0.5 md:text-left">{t.target}<span className="hidden xl:inline"> · {t.period}</span></p>
          <p className="mt-1 hidden text-[11px] font-medium md:block" style={{ color: statusColorVar(t.status) }}>{t.delta}</p>
        </Link>
      ))}
    </Card>
  );
}

function Row({ topic, active, onClick }: { topic: Topic; active: boolean; onClick: () => void }) {
  const { assignment, approval } = topic;
  const due = assignment && (assignment.due === dayToDateStr(0) ? "today" : formatDate(assignment.due + "T12:00:00Z"));
  const detail = assignment
    ? `${assignment.owner} · ${assignment.done ? "Complete" : "Due " + due}`
    : approval ? approvalLabel[approval.status] : topic.department;
  return (
    <li>
      <button type="button" aria-pressed={active} onClick={onClick} data-testid={`review-${topic.id}`}
        className={cn("flex w-full items-center gap-3 border-l-[3px] px-3 py-3.5 text-left transition-colors focus-visible:outline-offset-[-3px] xl:px-4",
          active ? "border-accent bg-accent-soft/55" : "border-transparent hover:bg-panel-2")}>
        {topic.reviewed
          ? <CheckCircle2 size={16} aria-label="Discussed" className="shrink-0 text-good" />
          : <Circle size={15} aria-label="Open" className={cn("shrink-0", active ? "text-accent" : "text-line-strong")} />}
        <div className="min-w-0 flex-1">
          <div className={cn("text-[13px] leading-snug font-semibold tracking-[-.01em]", active ? "text-accent" : "text-ink")}>{topic.title}</div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
            {assignment && <CalendarDays size={12} />}
            <span className={cn(assignment && !assignment.done && "font-medium text-ink-2", assignment?.done && "text-good")}>{detail}</span>
            {topic.note.trim() && <NotebookPen size={12} aria-label="Note saved" />}
          </div>
        </div>
        <ChevronRight size={14} aria-hidden className={cn("shrink-0", active ? "text-accent" : "text-muted")} />
      </button>
    </li>
  );
}

function Agenda({ topics }: { topics: Topic[] }) {
  const [section, setSection] = useState<Section>("issues");
  const [selected, setSelected] = useState("");
  useEffect(() => {
    const sync = () => {
      const name = location.hash.split("#").at(-1);
      setSection(entries.find((s) => s === name) ?? "issues");
      setSelected("");
    };
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);
  const tasks = followUps(topics);
  const groups = {
    issues: topics.filter((t) => t.section === "issues"),
    requests: topics.filter((t) => t.section === "requests"),
    decisions: topics.filter((t) => t.section === "decisions"),
    tasks,
  };
  const list = groups[section];
  const topic = list.find((t) => t.id === selected) ?? list[0];
  const remaining = topics.filter((t) => !t.reviewed);
  const reviewed = topics.length - remaining.length;
  const upcoming = remaining.filter((t) => !list.includes(t)).slice(0, Math.max(0, 6 - list.length));
  const unassigned = groups.requests.filter((t) => !t.assignment).length;
  const pending = groups.decisions.filter((t) => t.approval?.status === "pending").length;
  const open = tasks.filter((t) => !t.assignment?.done).length;
  const selectSection = (s: Section, id = "") => {
    setSection(s);
    setSelected(id);
    const prefix = location.hash.startsWith("#/") ? "#/review" : "";
    window.history.replaceState(window.history.state, "", `${prefix}#${s}`);
  };
  const next = () => {
    if (!topic) return;
    if (!topic.reviewed) discuss(topic.id, true);
    const nextTopic = remaining.find((t) => topics.indexOf(t) > topics.indexOf(topic)) ?? remaining.find((t) => t.id !== topic.id);
    if (nextTopic) {
      selectSection(nextTopic.section, nextTopic.id);
    } else {
      if (tasks.length) selectSection("tasks");
      toast("Review complete. Download the brief to keep a copy.");
    }
    if (window.matchMedia("(max-width: 767px)").matches) document.getElementById("review-detail")?.scrollIntoView({ block: "start" });
  };
  const choose = (id: string) => {
    setSelected(id);
    if (window.matchMedia("(max-width: 767px)").matches) document.getElementById("review-detail")?.scrollIntoView({ block: "start" });
  };

  return (
    <section aria-labelledby="agenda-heading" data-demo="agenda">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="agenda-heading" className="text-base font-semibold tracking-tight">Meeting agenda</h2>
          <span className="h-4 w-px bg-line" />
          <div className="hidden gap-0.5 sm:flex" aria-hidden>
            {topics.map((item) => <span key={item.id} className={cn("h-3 w-1.5 rounded-[2px] transition-colors", item.reviewed ? "bg-good" : item.id === topic?.id ? "bg-accent" : "bg-line")} />)}
          </div>
          <span aria-live="polite" className="text-xs text-muted">{reviewed} of {topics.length} discussed</span>
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
          <button onClick={() => selectSection("decisions")} className="hover:text-accent">{pending} pending {pending === 1 ? "decision" : "decisions"}</button>
          <button onClick={() => selectSection("requests")} className="hover:text-accent">{unassigned} unassigned {unassigned === 1 ? "request" : "requests"}</button>
          <button onClick={() => selectSection("tasks")} className="hover:text-accent">{open} open {open === 1 ? "follow-up" : "follow-ups"}</button>
        </div>
      </div>
      <Card className="overflow-hidden">
        <nav aria-label="Agenda sections" className="grid grid-cols-2 border-b border-line bg-panel-2 px-2 sm:flex sm:px-4">
          {entries.map((name) => (
            <button type="button" key={name} id={name} aria-pressed={section === name} onClick={() => selectSection(name)}
              className={cn("flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-[13px] font-medium transition-colors focus-visible:outline-offset-[-3px] sm:px-4",
                name === section ? "border-accent font-semibold text-accent" : "border-transparent text-muted hover:text-ink")}>
              {sections[name]}
              <span className={cn("grid h-5 min-w-5 place-items-center rounded-md px-1 text-[11px] font-semibold", name === section ? "bg-accent-soft text-accent" : "bg-line/60 text-muted")}>
                {groups[name].length}
              </span>
            </button>
          ))}
        </nav>
        {topic ? (
          <div className="grid min-w-0 grid-cols-1 md:grid-cols-[minmax(265px,37%)_minmax(0,1fr)]">
            <div className="border-b border-line md:border-r md:border-b-0">
              <ul className="max-h-72 divide-y divide-line overflow-auto md:max-h-[665px]">
                {list.map((row) => <Row key={row.id} topic={row} active={row.id === topic.id} onClick={() => choose(row.id)} />)}
              </ul>
              {section === "tasks" && <div className="flex items-center gap-2 border-t border-line bg-panel-2 px-4 py-3 text-xs text-muted">
                <Check size={14} />{tasks.length - open} of {tasks.length} follow-ups complete
              </div>}
              {upcoming.length > 0 && (
                <div className="hidden border-t border-line px-4 py-4 md:block xl:px-5">
                  <h3 className="mb-1.5 text-[10px] font-semibold tracking-[.1em] text-muted uppercase">Also on the agenda</h3>
                  <div className="divide-y divide-line">
                    {upcoming.map((item) => (
                      <button key={item.id} type="button" onClick={() => selectSection(item.section, item.id)}
                        className="group flex w-full items-center justify-between gap-2 py-2 text-left text-xs text-ink-2 hover:text-accent">
                        <span><span className="mb-0.5 block text-[11px] text-muted">{sections[item.section]} · {item.department}</span>{item.title}</span>
                        <ArrowUpRight size={13} className="shrink-0 text-muted group-hover:text-accent" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <TopicPanel key={topic.id} topic={topic} next={next} finished={!remaining.some((t) => t.id !== topic.id)} />
          </div>
        ) : (
          <div className="grid min-h-[275px] place-content-center gap-3 px-4 text-center">
            <ListChecks className="mx-auto size-6 text-accent" />
            <h3 className="font-semibold">{section === "tasks" ? "No follow-ups assigned yet" : "No items in this section"}</h3>
            <p className="max-w-sm text-[13px] text-muted">Select an issue or a data request to give it an owner and due date.</p>
            <div className="flex justify-center gap-2">
              <Button onClick={() => selectSection("issues")} size="sm"><ClipboardList size={13} />Review issues</Button>
              <Button onClick={() => selectSection("requests")} size="sm"><FileText size={13} />Data requests</Button>
            </div>
          </div>
        )}
      </Card>
      <p className="mt-3 text-xs leading-relaxed text-muted">Follow-ups stay in this demo session. Discussing an item leaves the source records and approval status unchanged. Nothing is sent.</p>
    </section>
  );
}

export function WeeklyReview() {
  const role = useSession((s) => s.role);
  const brain = useSession((s) => s.brain);
  const epoch = useSession((s) => s.epoch);
  const approvals = useApprovalsStore((s) => s.approvals);
  const review = useReview();
  const { data } = useData("dashboard", loadDashboard);
  const topics = agenda(role, brain, approvals, review);

  return (
    <Page title="Weekly review" sub={`L10 meeting · ${roleLabel(role)} · ${formatLongDate(DEMO_NOW)}`} right={
      <Button variant="primary" disabled={!data} onClick={() => {
        if (data) downloadBrief(role, data, topics);
      }} data-testid="review-download" title="Printable HTML with performance, decisions, assignments and this role’s notes">
        <Download size={15} />Download brief
      </Button>}>
      {data && brain.ready ? (
        <>
          <Performance data={data} role={role} />
          <Agenda topics={topics} key={`${role}:${epoch}`} />
        </>
      ) : <><Skeleton className="mb-5 h-28" /><Skeleton className="h-96" /></>}
    </Page>
  );
}
