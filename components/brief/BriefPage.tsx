"use client";
import { CalendarDays, Clock3 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Business } from "./Business";
import { DecisionBrief, Directors } from "./DecisionBrief";
import { FleetMap } from "@/components/fleet/FleetMap";
import { loadNetwork } from "@/lib/fleet";
import { DEMO_NOW, formatLongDate, formatTime } from "@/lib/time";
import { KpiTile } from "@/components/shared/KpiTile";
import { Card, Skeleton } from "@/components/ui";
import { t } from "@/lib/i18n/en";
import { formatPace } from "@/lib/kpi/linehaul";
import { morning } from "@/lib/morning";
import { loadDashboard } from "@/lib/selectors";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useSession } from "@/lib/store/session";
import { useReview } from "@/lib/store/review";
import { useData } from "@/lib/useData";

export function BriefPage() {
  const role = useSession((s) => s.role);
  const brain = useSession((s) => s.brain);
  const approvals = useApprovalsStore((s) => s.approvals);
  const assignments = useReview((s) => s.assignments);
  const { data } = useData("dashboard", loadDashboard);
  const { data: network } = useData("network", loadNetwork);
  const router = useRouter();
  const ceo = role === "ceo";
  const view = useSearchParams().get("view");
  const business = ceo && view === "business";
  const tiles = data?.tiles.filter((x) => ceo || x.id !== "rateIndex");
  const stats = network?.stats;
  const summary =
    data && network && brain.ready ? morning(role, brain.exceptions, approvals, data, network, assignments) : undefined;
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
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.68fr)_minmax(339px,1fr)]">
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
              <DecisionBrief key={role} summary={summary} />
            </div>
          </div>
          {ceo && summary && <Directors summary={summary} />}
        </>
      )}
    </div>
  );
}
