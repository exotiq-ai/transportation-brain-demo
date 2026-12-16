"use client";

import { ChevronRight, LayoutGrid, Search, SlidersHorizontal, Table2, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { Page } from "@/components/layout/AppShell";
import { useCompact } from "@/components/shared/useCompact";
import { Card, Skeleton } from "@/components/ui";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useAuditStore } from "@/lib/store/audit";
import { useSession } from "@/lib/store/session";
import { formatDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { DecisionSheet, DecisionState, RequestCard, Risk } from "./ApprovalCard";
import { ApprovalGrid } from "./ApprovalGrid";
import { approvalRows, matchingRows, riskLabel, type Column, type Request, type Sort } from "./model";

type View = "list" | "cards";
const select = "h-9 min-w-0 rounded-lg border border-line-strong bg-panel px-2 text-[13px] font-medium text-ink-2 max-lg:h-11";

export function ApprovalsPage() {
  const role = useSession(s => s.role);
  const epoch = useSession(s => s.epoch);
  const ready = useSession(s => s.brain.ready);
  const fallback = <Page title="Approvals"><Skeleton className="h-72" /></Page>;
  return ready ? <Suspense fallback={fallback}><Workspace key={`${role}-${epoch}`} /></Suspense> : fallback;
}

function Workspace() {
  const role = useSession(s => s.role);
  const approvals = useApprovalsStore(s => s.approvals);
  const traces = useAuditStore(s => s.traces);
  const rows = useMemo(() => approvalRows(role, approvals, traces), [role, approvals, traces]);
  const pending = rows.filter(row => row.a.status === "pending");
  const reviewed = rows.filter(row => row.a.status !== "pending")
    .sort((a, b) => (b.a.decidedAt ?? "").localeCompare(a.a.decidedAt ?? ""));
  const high = pending.filter(r => r.a.risk === "high").length;
  const departments = [...new Set(pending.map(r => r.department))].sort();
  const phone = useCompact();
  const router = useRouter();
  const requested = useSearchParams().get("review");
  const [anchor, setAnchor] = useState("");
  const [detail, setDetail] = useState("");
  const [chosen, setChosen] = useState<View>();
  const view = chosen ?? (phone ? "cards" : "list");
  const [showFilters, setShowFilters] = useState(false);
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [risk, setRisk] = useState("");
  const [sort, setSort] = useState<Sort>({ key: "risk", desc: false });

  useEffect(() => {
    const sync = () => {
      const id = window.location.hash.match(/#(APR-\d+)$/)?.[1] ?? "";
      setAnchor(id);
      if (id && window.matchMedia("(max-width: 767px)").matches) setDetail(id);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  const active = rows.find(row => row.a.id === (detail || requested));
  const close = () => {
    setDetail("");
    if (requested || anchor) router.replace("/approvals", { scroll: false });
    setAnchor("");
  };
  const review = (row: Request) => setDetail(row.a.id);
  const filtered = matchingRows(pending, query, department, risk, sort);
  const clear = () => { setQuery(""); setRisk(""); setDepartment(""); };
  const onSort = (key: Column) => setSort({ key, desc: sort.key === key ? !sort.desc : false });
  const filtering = !!(query || department || risk);

  return (
    <Page title="Approvals" sub={phone ? undefined : role === "ceo"
      ? "Decisions are logged in the simulation. Nothing is sent."
      : "Operations requests only. Decisions stay in the simulation."}
      right={
        <div role="group" aria-label="Approval layout" className="flex rounded-xl border border-line bg-panel-2 p-1">
          {(["list", "cards"] as const).map(v => {
            const Icon = v === "list" ? Table2 : LayoutGrid;
            return (
              <button type="button" key={v} data-testid={`approvals-${v}`} onClick={() => setChosen(v)} aria-pressed={view === v}
                className={cn("flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-[13px] font-medium transition-colors max-lg:h-10 lg:px-3",
                  view === v ? "border-line bg-panel text-ink shadow-sm" : "border-transparent text-muted hover:text-ink")}>
                <Icon size={15} aria-hidden />{v === "list" ? "List" : "Cards"}
              </button>
            );
          })}
        </div>
      }>
      <section data-demo="approvals-list" aria-label="Pending requests">
        <div className={cn("rounded-xl border border-line bg-panel", view === "list" && "overflow-hidden")}>
          <div className={cn("flex flex-wrap items-center gap-2 px-3 py-2 md:px-4 md:py-3", showFilters && "max-md:pb-3")}>
            <div className="mr-auto flex items-center gap-2 max-md:w-full">
              <h2 className="text-[15px] font-semibold">Pending <span className="ml-1 text-muted">{pending.length}</span></h2>
              {high > 0 && (
                <button type="button" aria-pressed={risk === "high"} onClick={() => setRisk(risk === "high" ? "" : "high")}
                  className={cn("inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-bad hover:bg-bad-soft max-lg:min-h-10",
                    risk === "high" && "bg-bad-soft")}>
                  <span className="size-1.5 rounded-full bg-bad" />{high} high risk
                  {risk === "high" && <X size={12} aria-hidden />}
                </button>
              )}
              {phone && pending.length > 0 && (
                <button type="button" onClick={() => setShowFilters(!showFilters)} aria-expanded={showFilters}
                  className={cn("ml-auto flex min-h-11 items-center gap-1.5 text-[13px] font-medium", (showFilters || filtering) && "text-accent")}>
                  <SlidersHorizontal size={15} />
                  {filtering ? `Filters (${filtered.length})` : "Filters"}
                </button>
              )}
            </div>
            {pending.length > 0 && (!phone || showFilters) && (
              <>
                <label className="flex min-w-0 items-center gap-2 rounded-lg border border-line-strong px-2.5 focus-within:border-accent focus-within:ring-1 focus-within:ring-accent max-sm:w-full">
                  <Search size={15} className="shrink-0 text-muted" />
                  <input type="search" className="h-[34px] w-40 min-w-0 flex-1 text-[13px] focus-visible:outline-none max-lg:h-[42px] xl:w-52"
                    placeholder="Search requests" aria-label="Search requests" value={query} onChange={e => setQuery(e.target.value)} />
                </label>
                {role === "ceo" && (
                  <select className={cn(select, "max-sm:flex-1")} aria-label="Department" value={department} onChange={e => setDepartment(e.target.value)}>
                    <option value="">All departments</option>
                    {[...new Set([...departments, department])].filter(Boolean).map(d => <option key={d}>{d}</option>)}
                  </select>
                )}
                <select className={cn(select, "max-sm:flex-1")} aria-label="Risk" value={risk} onChange={e => setRisk(e.target.value)}>
                  <option value="">All risks</option>
                  {Object.entries(riskLabel).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
                </select>
                {view === "cards" && (
                  <select className={cn(select, "max-sm:w-full")} aria-label="Sort cards" value={`${sort.key}-${Number(sort.desc)}`}
                    onChange={e => {
                      const [key, desc] = e.target.value.split("-");
                      setSort({ key: key as Column, desc: desc === "1" });
                    }}>
                    <option value="risk-0">Highest risk</option><option value="risk-1">Lowest risk</option>
                    <option value="time-1">Newest first</option><option value="time-0">Oldest first</option>
                    <option value="request-0">Request A–Z</option><option value="request-1">Request Z–A</option>
                    <option value="department-0">Department A–Z</option><option value="department-1">Department Z–A</option>
                    <option value="impact-0">Impact A–Z</option><option value="impact-1">Impact Z–A</option>
                  </select>
                )}
                {filtering && <button onClick={clear} type="button" className="min-h-9 px-1 text-[13px] font-medium text-accent hover:underline">Clear filters</button>}
              </>
            )}
          </div>
          {!filtered.length ? (
            <div className="border-t border-line px-4 py-9 text-center text-sm text-muted">
              {pending.length ? (
                <>No requests match your filters. <button type="button" onClick={clear} className="font-medium text-accent hover:underline">Show all</button></>
              ) : "No requests awaiting review."}
            </div>
          ) : view === "list" && (
            <ApprovalGrid rows={filtered} total={pending.length} sort={sort} onSort={onSort} review={review} highlight={anchor}
              key={[anchor, sort.key, sort.desc, ...filtered.map(r => r.a.id)].join(":")} />
          )}
        </div>
        {view === "cards" && filtered.length > 0 && (
          <ul data-testid="approvals-pending" className="mt-2.5 grid gap-2.5 sm:grid-cols-2 lg:mt-3 lg:gap-3 min-[1640px]:grid-cols-4">
            {filtered.map(row => <RequestCard key={row.a.id} row={row} id={row.a.id} open={() => review(row)} />)}
          </ul>
        )}
      </section>
      {reviewed.length > 0 && (
        <Card className="mt-5 overflow-hidden">
          <h2 className="border-b border-line px-4 py-3 text-[15px] font-semibold">Reviewed <span className="ml-1 text-muted">{reviewed.length}</span></h2>
          <ul data-testid="approvals-decided" className="divide-y divide-line">
            {reviewed.map(r => (
              <li key={r.a.id} id={r.a.id} data-testid={`approval-${r.a.id}`} data-status={r.a.status} className="target:bg-accent-soft">
                <button onClick={() => review(r)} aria-haspopup="dialog" data-testid={`review-${r.a.id}`}
                  className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left text-[13px] hover:bg-panel-2">
                  <span className="font-mono text-xs text-muted">{r.a.id}</span>
                  <span className="flex-1 font-medium max-sm:basis-[65%]">
                    {r.title}
                    {r.scenario && <span className="mt-0.5 block text-xs text-sim">{r.scenario.label}</span>}
                  </span>
                  <span className="hidden w-20 md:block"><Risk a={r.a} /></span>
                  <span className="min-w-36"><DecisionState a={r.a} /></span>
                  <span className="ml-auto text-xs text-muted">{r.a.decidedAt && formatDateTime(r.a.decidedAt)}</span>
                  <ChevronRight className="size-4 text-muted max-sm:hidden" />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {active && <DecisionSheet row={active} onClose={close} />}
    </Page>
  );
}
