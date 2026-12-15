"use client";
import {
  ArrowRight,
  CalendarDays,
  ChevronRight,
  CircleHelp,
  Clock3,
  FileSearch,
  Route,
  TrendingUp,
  Truck,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Business } from "./Business";
import { FleetMap } from "@/components/fleet/FleetMap";
import { loadNetwork } from "@/lib/fleet";
import { DEMO_NOW, formatLongDate, formatTime } from "@/lib/time";
import { pct } from "@/lib/format";
import { sum } from "@/lib/kpi";
import { ApprovalCard } from "@/components/approvals/ApprovalCard";

import { StatusBadge, SystemChip } from "@/components/shared/bits";
import { ExceptionRow } from "@/components/shared/ExceptionRow";
import { KpiTile } from "@/components/shared/KpiTile";
import { Card, SectionTitle, Sheet, Skeleton } from "@/components/ui";
import { actorName, config } from "@/lib/config";
import { t } from "@/lib/i18n/en";
import { formatPace } from "@/lib/kpi/linehaul";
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
  const { data: network } = useData("network", loadNetwork);
  const [read, setRead] = useState(false);
  const router = useRouter();
  const ceo = role === "ceo";
  const view = useSearchParams().get("view");
  const business = ceo && view === "business";
  const exceptions = visibleTo(role, brain.exceptions);
  const pending = visibleTo(
    role,
    approvals.filter((a) => a.status === "pending"),
  );
  const missing = visibleTo(role, brain.missing);
  const sentences = brain.brief?.sentences.filter((s) => canSeeDirector(role, s.directorSlug)) ?? [];
  const tiles = data?.tiles.filter((x) => ceo || x.id !== "rateIndex");

  const problem = data?.deadhead.hubs.slice().sort((a, b) => b.deadhead - a.deadhead)[0];
  const short = data?.workforce.points.filter((p) => p.weekOffset === 1).sort((a, b) => b.gapLoads - a.gapLoads)[0];
  const lanes = data?.lanes.filter((l) => l.underpriced) ?? [];
  const lift = sum(lanes, (l) => l.annualValue);
  const stats = network?.stats;
  const highlights = [
    {
      title: problem?.hub + " empty miles",
      Icon: Route,
      tag: problem && pct(problem.deadhead),
      tone: "text-bad",
      summary: brain.brief?.lostBackhauls + " return lanes lost their pickups.",
      href: "/directors/operations?tab=deadhead#kpis",
      line:
        "A pickup change left " +
        brain.brief?.lostBackhauls +
        " lanes empty. Fleet deadhead rose to " +
        (data && pct(data.deadhead.fleet)) +
        ".",
    },
    {
      title: short?.hub + " capacity",
      Icon: UsersRound,
      tag: short?.gapLoads + " short",
      tone: "text-warn",
      summary: "Next week’s coverage is " + (short && pct(short.pct, 0)) + " of demand.",
      href: "/directors/operations?tab=workforce#kpis",
      line:
        "Next week covers " +
        (short && pct(short.pct, 0)) +
        " of demand. Review spare slots and shop returns to reach " +
        config.kpis.workforce105.target +
        "%.",
    },
    ceo
      ? {
          title: "Premium pricing",
          Icon: TrendingUp,
          tag: "+$" + (lift / 1000000).toFixed(1) + "M",
          tone: "text-good",
          summary: lanes.length + " lanes could earn more at market rates.",
          href: "/directors/pricing",
          line:
            lanes.length +
            " lanes beat " +
            config.kpis.premiumLane.minOnTime +
            "% on time. See annual upside at market rates.",
        }
      : {
          title: "Service recovery",
          Icon: Truck,
          tag: (stats?.late ?? 0) + " late",
          tone: "text-warn",
          href: "/fleet?status=late",
          summary: "Check arrival windows with dispatch.",
          line: "Check loads behind schedule before the next dispatch window.",
        },
  ];
  return (
    <div className="mx-auto w-full max-w-[1540px] px-4 pt-4 pb-6 sm:px-6 sm:pt-5 xl:px-7">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-1">
        <div className="flex w-full items-center justify-between gap-1 sm:w-auto sm:gap-5">
          <h1 className="text-[25px] font-semibold tracking-[-.045em] sm:text-[26px]">
            {ceo ? t.nav.brief : t.nav.briefVp}
          </h1>
          {ceo && (
            <nav
              aria-label="Brief view"
              className="flex rounded-[10px] border border-line bg-panel-2 p-0.5 text-[13px] font-medium sm:text-xs max-md:bg-line/60"
            >
              {[
                { title: "Operations", href: "/", active: !business },
                { title: "Business", href: "/?view=business", active: business },
              ].map((tab) => (
                <Link
                  key={tab.title}
                  href={tab.href}
                  scroll={false}
                  aria-current={tab.active ? "page" : undefined}
                  className={`flex min-h-9 items-center rounded-lg px-3 transition-colors sm:min-h-0 sm:rounded-md sm:py-1.5 ${tab.active ? "bg-panel text-ink shadow-sm ring-1 ring-line" : "text-muted hover:text-ink"}`}
                >
                  {tab.title === "Operations" ? (
                    <>
                      <span className="min-[390px]:hidden">Ops</span>
                      <span className="hidden min-[390px]:inline">Operations</span>
                    </>
                  ) : (
                    tab.title
                  )}
                </Link>
              ))}
            </nav>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted max-sm:mt-1.5">
          {ceo && data?.salesPace && !business ? (
            <>
              <Link
                data-testid="sales-pace"
                href="/?view=business"
                title="Four weeks of delivered linehaul × 13. Open business performance."
                className="inline-flex items-center gap-1.5 hover:text-accent"
              >
                <strong className="text-ink tracking-tight text-sm">{formatPace(data.salesPace)}</strong>
                <span className="hidden min-[1200px]:inline">annualized linehaul</span>
                <span className="min-[1200px]:hidden">annualized</span>
              </Link>
              <span className="mx-1 h-3 border-l border-line-strong" />
            </>
          ) : null}
          <CalendarDays className="hidden size-3.5 sm:block" />
          <span className="hidden xl:inline">{formatLongDate(DEMO_NOW)}</span>
          <span className="xl:hidden">
            {new Intl.DateTimeFormat("en-US", {
              weekday: "short",
              month: "short",
              day: "numeric",
              timeZone: "America/New_York",
            }).format(DEMO_NOW)}
          </span>
          <span className="mx-1 h-3 border-l border-line-strong" />
          <Clock3 className="hidden size-3.5 sm:block" />
          {formatTime(DEMO_NOW)} ET
        </div>
      </div>
      {business ? (
        <Business />
      ) : (
        <>
          <div className="mb-6 flex flex-col gap-4">
            <section aria-label={t.brief.kpis} className="max-md:order-2">
              <div className="mb-2 flex items-center justify-between md:hidden">
                <h2 className="text-[17px] font-semibold">Performance</h2>
                <span className="text-xs text-muted">8-week trends</span>
              </div>
              <div
                data-demo="kpi-row"
                data-testid="kpi-row"
                className={`kpi-grid grid grid-cols-1 max-md:divide-y max-md:divide-line max-md:overflow-hidden max-md:rounded-xl max-md:border max-md:border-line max-md:bg-panel md:gap-2.5 xl:gap-3.5 ${ceo ? "md:grid-cols-5" : "md:grid-cols-4"}`}
              >
                {tiles
                  ? tiles.map((x) => <KpiTile key={x.id} tile={x} />)
                  : Array.from({ length: ceo ? 5 : 4 }, (_, i) => <Skeleton key={i} className="h-[134px]" />)}
              </div>
            </section>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.85fr)_minmax(303px,1fr)]">
              <Card
                data-demo="network"
                className="grid grid-rows-[clamp(218px,29dvh,278px)_auto] overflow-hidden md:min-h-[398px] md:grid-rows-[1fr_auto]"
              >
                {network && stats ? (
                  <>
                    <FleetMap
                      compact
                      units={network.units}
                      onUnit={(u) => router.push("/fleet?unit=" + u.unit)}
                      onHub={(id) => router.push("/fleet?hub=" + id)}
                      onGateway={(id) => router.push("/fleet?gateway=" + id + "&status=border")}
                    />
                    <div className="grid grid-cols-4 divide-x divide-line py-3 max-md:text-center">
                      {[
                        { label: "Total units", value: stats.total, filter: "" },
                        { label: "In transit", value: stats.moving, filter: "moving" },
                        { label: "Behind schedule", value: stats.late, filter: "late" },
                        { label: "In shop", value: stats.shop, filter: "in_shop" },
                      ].map((s) => (
                        <Link
                          key={s.label}
                          className="group flex flex-col px-1 hover:text-accent md:px-3 xl:px-5"
                          href={s.filter ? "/fleet?status=" + s.filter : "/fleet"}
                        >
                          <span className="text-[11px] font-medium text-muted group-hover:text-accent xl:text-xs">
                            {s.filter === "late" ? (
                              <>
                                <span className="md:hidden">Late</span>
                                <span className="hidden md:inline">{s.label}</span>
                              </>
                            ) : (
                              s.label
                            )}
                          </span>
                          <span
                            className={`mt-0.5 text-xl leading-tight font-semibold tracking-tight ${s.filter === "late" ? "text-bad" : ""}`}
                          >
                            {s.value}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </>
                ) : (
                  <Skeleton className="h-full" />
                )}
              </Card>
              <Card
                data-demo="brief-card"
                data-testid="brief-card"
                className="flex flex-col px-4 pt-3.5 pb-0 md:min-h-[398px] md:pt-4 md:pb-3 xl:px-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-[17px] font-semibold md:text-base">{t.brief.morning}</h2>
                  <span className="text-xs font-medium text-muted">{config.clock.briefGeneratedAt}</span>
                </div>
                {data && stats && brain.ready ? (
                  <>
                    <div className="mt-0.5 grid flex-1 divide-y divide-line md:my-1.5">
                      {highlights.map(({ title, tag, line, href, tone, Icon, summary }) => (
                        <Link
                          href={href}
                          key={title}
                          className="group flex flex-col justify-center gap-0.5 py-2.5 md:gap-1.5 md:py-3"
                        >
                          <div className="flex items-center gap-1.5 text-[14px] font-semibold tracking-[-.02em] group-hover:text-accent md:gap-2 md:text-[13px] xl:text-sm">
                            <Icon className="hidden size-4 text-muted md:block" />
                            {title}
                            <span className={`ml-auto shrink-0 font-semibold ${tone}`}>{tag}</span>
                            <ChevronRight className="size-3.5 text-muted transition group-hover:translate-x-1" />
                          </div>
                          <div className="text-[13px] leading-snug text-muted md:text-xs md:leading-relaxed xl:text-[13px]">
                            <span className="md:hidden">{summary}</span>
                            <span className="hidden md:inline">{line}</span>
                          </div>
                        </Link>
                      ))}
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-line md:pt-3 md:pb-1 max-md:[&>button]:min-h-11 max-md:[&>button]:text-[13px]">
                      <button
                        className="flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
                        onClick={() => setRead(true)}
                      >
                        Full brief <ArrowRight className="size-3.5" />
                      </button>
                      {ceo && brain.brief && (
                        <button
                          data-testid="brief-how"
                          title={t.brief.how}
                          onClick={() => openTrace(brain.brief!.traceId)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-accent"
                        >
                          <FileSearch className="size-3.5" />
                          View sources
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <Skeleton className="my-4 flex-1" />
                )}
              </Card>
            </div>
          </div>
          <Sheet
            open={read}
            onOpenChange={setRead}
            title={t.brief.morning}
            description={`Generated ${config.clock.briefGeneratedAt} ET · ${ceo ? "CEO" : "Operations"}`}
          >
            <div className="space-y-4 p-5">
              {sentences.map((s, i) => (
                <p key={i} className="border-b border-line pb-4 text-[15px] leading-relaxed">
                  {s.text}
                </p>
              ))}
              <Link
                className="inline-flex gap-1 text-sm font-medium text-accent"
                onClick={() => setRead(false)}
                href="/approvals"
              >
                Review decisions ({pending.length}) <ArrowRight className="size-4" />
              </Link>
              {ceo && (
                <button
                  className="block text-sm font-medium text-accent"
                  onClick={() => openTrace(brain.brief!.traceId)}
                >
                  {t.brief.how}
                </button>
              )}
            </div>
          </Sheet>

          <div className="mb-6 grid gap-6 lg:grid-cols-[1fr_1.33fr]">
            <section aria-labelledby="dec-h">
              <SectionTitle
                id="dec-h"
                title={t.brief.decisions}
                right={
                  <Link href="/approvals" className="text-xs font-semibold text-accent hover:underline">
                    All approvals ({pending.length})
                  </Link>
                }
              />
              {brain.ready ? (
                pending.length ? (
                  <ul data-testid="decisions" className="space-y-2.5">
                    {pending.slice(0, 3).map((a) => (
                      <ApprovalCard key={a.id} a={a} compact />
                    ))}
                  </ul>
                ) : (
                  <Card className="p-4 text-sm text-muted">{t.brief.noDecisions}</Card>
                )
              ) : (
                <Skeleton className="h-64" />
              )}
            </section>
            <section aria-labelledby="ex-h">
              <SectionTitle id="ex-h" title={t.brief.exceptions} />
              {brain.ready ? (
                <Card>
                  <ul data-testid="exceptions" className="divide-y divide-line">
                    {exceptions.map((e) => (
                      <ExceptionRow key={e.id} e={e} />
                    ))}
                  </ul>
                </Card>
              ) : (
                <Skeleton className="h-64" />
              )}
            </section>
          </div>

          {ceo && (
            <section aria-labelledby="dir-h" className="mb-6">
              <SectionTitle id="dir-h" title={t.brief.directors} />
              <div data-testid="director-strip" className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
                {config.directors.map((d) => {
                  const ex = brain.exceptions.filter((e) => e.directorSlug === d.slug);
                  const h = directorHealth(ex);
                  return (
                    <Link
                      key={d.slug}
                      href={`/directors/${d.slug}`}
                      className="rounded-xl border border-line bg-panel p-3 hover:border-accent"
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="text-[13px] leading-tight font-semibold text-ink">{d.name}</div>
                        {d.state === "preview" && (
                          <span className="rounded bg-panel-2 px-1 py-0.5 text-[10px] font-semibold text-muted">
                            Preview
                          </span>
                        )}
                      </div>
                      <div className="mt-2">
                        <StatusBadge
                          status={h.status}
                          label={
                            h.status === "on_target" ? "Healthy" : h.status === "watch" ? "Watch" : "Needs attention"
                          }
                        />
                      </div>
                      <div className="mt-2 text-[11px] text-muted">
                        {ex.length} open exception{ex.length === 1 ? "" : "s"}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-ink-2">{h.line}</p>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          <section aria-labelledby="md-h" className="mb-10">
            <SectionTitle
              id="md-h"
              title={t.brief.missing}
              right={
                <Link href="/review#requests" className="text-xs font-semibold text-accent">
                  Assign follow-ups →
                </Link>
              }
              sub={t.brief.missingSub}
            />
            {brain.ready ? (
              <ul data-demo="missing-data" data-testid="missing-data" className="grid gap-3 lg:grid-cols-3">
                {missing.map((m) => (
                  <li
                    key={m.id}
                    className="flex flex-col rounded-xl border border-dashed border-line-strong bg-panel p-4"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
                      <CircleHelp aria-hidden className="h-3.5 w-3.5" />
                      {actorName(m.agentId)}
                    </div>
                    <p className="mt-1.5 flex-1 text-sm font-medium text-ink">&ldquo;{m.text}&rdquo;</p>
                    <p className="mt-2 text-xs text-ink-2">
                      <span className="font-semibold">What would help: </span>
                      {m.ask}
                    </p>
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <div className="flex gap-1">
                        {m.systems.map((s) => (
                          <SystemChip key={s} id={s} />
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => openTrace(m.traceId)}
                        className="text-xs font-semibold text-accent hover:underline"
                      >
                        {t.actions.explain}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Skeleton className="h-32" />
            )}
          </section>
        </>
      )}
    </div>
  );
}
