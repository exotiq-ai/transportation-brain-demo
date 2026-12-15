"use client";
import { CircleHelp, FileSearch, Sunrise } from "lucide-react";
import Link from "next/link";
import { ApprovalCard } from "@/components/approvals/ApprovalCard";
import { Page } from "@/components/layout/AppShell";
import { StatusBadge, SystemChip } from "@/components/shared/bits";
import { ExceptionRow } from "@/components/shared/ExceptionRow";
import { KpiTile } from "@/components/shared/KpiTile";
import { Card, SectionTitle, Skeleton } from "@/components/ui";
import { actorName, config } from "@/lib/config";
import { t } from "@/lib/i18n/en";
import type { KpiStatus } from "@/lib/kpi";
import { canSeeDirector, visibleTo } from "@/lib/permissions";
import { loadDashboard } from "@/lib/selectors";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useSession } from "@/lib/store/session";
import type { Exception } from "@/lib/types";
import { useData } from "@/lib/useData";

function directorHealth(ex: Exception[]): { status: KpiStatus; line: string } {
  if (!ex.length) return { status: "on_target", line: "Nothing flagged overnight." };
  const top = ex[0];
  return { status: ex.some((e) => e.severity === "high") ? "off_target" : "watch", line: top.title };
}

export function BriefPage() {
  const role = useSession((s) => s.role);
  const brain = useSession((s) => s.brain);
  const openTrace = useSession((s) => s.openTrace);
  const approvals = useApprovalsStore((s) => s.approvals);
  const { data } = useData("dashboard", loadDashboard);
  const ceo = role === "ceo";
  const exceptions = visibleTo(role, brain.exceptions);
  const pending = visibleTo(role, approvals.filter((a) => a.status === "pending"));
  const missing = visibleTo(role, brain.missing);
  const sentences = brain.brief?.sentences.filter((s) => canSeeDirector(role, s.directorSlug)) ?? [];
  const tiles = data?.tiles.filter((x) => ceo || x.id !== "rateIndex");

  return (
    <Page title={ceo ? t.nav.brief : t.nav.briefVp} sub={ceo ? "What happened, what needs you, what is coming." : "Operations only. Other directors are not part of this view."}>
      <Card data-demo="brief-card" data-testid="brief-card" className="mb-5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-accent uppercase"><Sunrise aria-hidden className="h-4 w-4" />{t.brief.morning}</div>
          <div className="text-xs text-muted">{t.brief.generated} {config.clock.briefGeneratedAt} by {config.ceoAgent.name}</div>
        </div>
        {brain.ready ? (
          <>
            <div className="mt-3 max-w-4xl space-y-2 text-[15px] leading-relaxed text-ink">{sentences.map((s, i) => <p key={i}>{s.text}</p>)}</div>
            {ceo && brain.brief && (
              <button type="button" data-testid="brief-how" onClick={() => openTrace(brain.brief!.traceId)} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
                <FileSearch aria-hidden className="h-4 w-4" />{t.brief.how}
              </button>
            )}
          </>
        ) : <div className="mt-3 space-y-2"><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-10/12" /><Skeleton className="h-4 w-8/12" /></div>}
      </Card>

      <section aria-labelledby="kpis-h" className="mb-6">
        <SectionTitle id="kpis-h" title={t.brief.kpis} sub={data ? `Last 7 days: ${data.weekLabel}. Click a tile for the detail.` : undefined} />
        <div data-demo="kpi-row" data-testid="kpi-row" className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
          {tiles ? tiles.map((x) => <KpiTile key={x.id} tile={x} />) : Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-[148px]" />)}
        </div>
      </section>

      <div className="mb-6 grid gap-6 xl:grid-cols-[1fr_1.25fr]">
        <section aria-labelledby="dec-h">
          <SectionTitle id="dec-h" title={t.brief.decisions} sub="Agents recommend. A person decides." right={<Link href="/approvals" className="text-xs font-semibold text-accent hover:underline">All approvals ({pending.length})</Link>} />
          {brain.ready ? pending.length ? <ul data-testid="decisions" className="space-y-2.5">{pending.slice(0, 3).map((a) => <ApprovalCard key={a.id} a={a} compact />)}</ul>
            : <Card className="p-4 text-sm text-muted">{t.brief.noDecisions}</Card> : <Skeleton className="h-64" />}
        </section>
        <section aria-labelledby="ex-h">
          <SectionTitle id="ex-h" title={t.brief.exceptions} sub="Ranked by severity. Explain opens the tool calls behind each one." />
          {brain.ready ? (
            <Card><ul data-testid="exceptions" className="divide-y divide-line">{exceptions.map((e) => <ExceptionRow key={e.id} e={e} />)}</ul></Card>
          ) : <Skeleton className="h-64" />}
        </section>
      </div>

      {ceo && (
        <section aria-labelledby="dir-h" className="mb-6">
          <SectionTitle id="dir-h" title={t.brief.directors} sub="One AI director per department. Only Operations is fully built in this prototype." />
          <div data-testid="director-strip" className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
            {config.directors.map((d) => {
              const ex = brain.exceptions.filter((e) => e.directorSlug === d.slug);
              const h = directorHealth(ex);
              return (
                <Link key={d.slug} href={`/directors/${d.slug}`} className="rounded-xl border border-line bg-panel p-3 hover:border-accent">
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="text-[13px] leading-tight font-semibold text-ink">{d.name}</div>
                    {d.state === "preview" && <span className="rounded bg-panel-2 px-1 py-0.5 text-[10px] font-semibold text-muted">Preview</span>}
                  </div>
                  <div className="mt-2"><StatusBadge status={h.status} label={h.status === "on_target" ? "Healthy" : h.status === "watch" ? "Watch" : "Needs attention"} /></div>
                  <div className="mt-2 text-[11px] text-muted">{ex.length} open exception{ex.length === 1 ? "" : "s"}</div>
                  <p className="mt-0.5 line-clamp-2 text-xs text-ink-2">{h.line}</p>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <section aria-labelledby="md-h" className="mb-10">
        <SectionTitle id="md-h" title={t.brief.missing} sub={t.brief.missingSub} />
        {brain.ready ? (
          <ul data-demo="missing-data" data-testid="missing-data" className="grid gap-3 lg:grid-cols-3">
            {missing.map((m) => (
              <li key={m.id} className="flex flex-col rounded-xl border border-dashed border-line-strong bg-panel p-4">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted"><CircleHelp aria-hidden className="h-3.5 w-3.5" />{actorName(m.agentId)}</div>
                <p className="mt-1.5 flex-1 text-sm font-medium text-ink">&ldquo;{m.text}&rdquo;</p>
                <p className="mt-2 text-xs text-ink-2"><span className="font-semibold">What would help: </span>{m.ask}</p>
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <div className="flex gap-1">{m.systems.map((s) => <SystemChip key={s} id={s} />)}</div>
                  <button type="button" onClick={() => openTrace(m.traceId)} className="text-xs font-semibold text-accent hover:underline">{t.actions.explain}</button>
                </div>
              </li>
            ))}
          </ul>
        ) : <Skeleton className="h-32" />}
      </section>
    </Page>
  );
}
