"use client";

import { ArrowRight, ArrowUpRight, Check, CheckCircle2, ChevronDown, ChevronRight, FileSearch, RotateCcw, Route, ShieldCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { ScenarioNote } from "@/components/approvals/ScenarioNote";
import { scenarios } from "@/components/approvals/scenarios";
import { PricingPortfolio } from "@/components/directors/PricingPortfolio";
import { AgentPanel } from "@/components/directors/AgentPanel";
import { Page, RoleNotAllowed } from "@/components/layout/AppShell";
import { useCompact } from "@/components/shared/useCompact";
import { SystemChip } from "@/components/shared/bits";
import { Button, Card, Sheet, Skeleton } from "@/components/ui";
import { coveredLanes, laneEvidence, loadPricing, queuePrices } from "@/lib/agents/plans/pricing";
import { config, directorBySlug } from "@/lib/config";
import { num, pct, signed, usd, usd2 } from "@/lib/format";
import { formatPace } from "@/lib/kpi/linehaul";
import { priceScenario, type LaneQuote, type PriceScenario, type PricingBook, type PricingTerms } from "@/lib/kpi/pricing";
import { canSeeDirector } from "@/lib/permissions";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useSession } from "@/lib/store/session";
import { dayLabel, weekRange } from "@/lib/time";
import { useData } from "@/lib/useData";
import { cn } from "@/lib/utils";

const compactQuery = "(max-width: 1023px)";
const k = config.kpis.premiumLane;
const defaults = { marketPct: 100, retainedPct: 100 };
const moneyChange = (v: number) => `${v > 0 ? "+" : ""}${usd(v)}`;
const lanesLabel = (n: number) => `${n} lane${n === 1 ? "" : "s"}`;
const icon = "size-3.5";
const caption = "text-xs font-medium text-muted";
const axisMoney = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });

export function PricingPage() {
  const role = useSession((s) => s.role);
  const epoch = useSession((s) => s.epoch);
  if (!canSeeDirector(role, "pricing")) return <RoleNotAllowed what="Pricing and revenue" />;
  return <PricingWorkspace key={epoch} />;
}

function PricingWorkspace() {
  const { data } = useData("pricing", loadPricing);
  const [portfolio, setPortfolio] = useState(false);
  const openTrace = useSession((s) => s.openTrace);
  return (
    <Page title="Pricing & revenue" sub={`Rate scenarios · Four weeks ending ${dayLabel(-1)}`}
      right={data && <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-lg:[&>button]:h-11 max-lg:[&>button]:rounded-xl max-sm:[&>button]:flex-1">
        <Button onClick={() => setPortfolio(true)} data-testid="pricing-portfolio-open"><Route className={icon} />Margin by lane</Button>
        <Button onClick={() => openTrace(data.traceId)}><FileSearch className={icon} />Show inputs</Button>
        <Link className="hidden items-center gap-1 text-[13px] font-medium text-accent hover:underline sm:inline-flex" href="/approvals">Approvals <ArrowUpRight className={icon} /></Link>
      </div>}>
      {data && portfolio && <PricingPortfolio book={data.book} onClose={() => setPortfolio(false)} />}
      {!data ? <div className="space-y-4"><Skeleton className="h-72" /><Skeleton className="h-96" /></div>
        : data.book.lanes.length ? <PricingBoard book={data.book} />
        : <Card className="p-6">No lanes qualify at the current service and rate thresholds.</Card>}
    </Page>
  );
}

function FleetPace({ scenario, review = false }: { scenario: PriceScenario; review?: boolean }) {
  const { annualFleetRevenue, projectedFleetRevenue } = scenario;
  return (
    <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-muted sm:text-[13px]">
      <span>Annualized fleet linehaul</span>
      <span className="inline-flex items-center gap-1.5 font-semibold text-ink" data-testid={review ? "pricing-review-pace" : "pricing-fleet-pace"}>
        <span title={usd(annualFleetRevenue, 2)}>
          <span className="sr-only">Current </span>{formatPace(annualFleetRevenue)}
        </span>
        {scenario.included.length > 0 && (
          <>
            <ArrowRight size={13} aria-hidden className="text-muted" />
            <span title={usd(projectedFleetRevenue, 2)}>
              <span className="sr-only">With this scenario </span>{formatPace(projectedFleetRevenue)}
            </span>
          </>
        )}
      </span>
    </div>
  );
}

function PricingBoard({ book }: { book: PricingBook }) {
  const compact = useCompact(compactQuery);
  const approvals = useApprovalsStore((s) => s.approvals);
  const openTrace = useSession((s) => s.openTrace);
  const all = book.lanes.map((l) => l.laneId);
  const [selected, setSelected] = useState(all);
  const [terms, setTerms] = useState<PricingTerms>(defaults);
  const [detailId, setDetailId] = useState<string>();
  const [agent, setAgent] = useState<string | null>(null);
  const [review, setReview] = useState(false);
  const [showGap, setShowGap] = useState(false);
  const [receipt, setReceipt] = useState<{ id: string; traceId: string }>();
  const covered = coveredLanes(approvals);
  const available = all.filter((id) => !covered.has(id));
  const eligible = selected.filter((id) => !covered.has(id));
  const scenario = priceScenario(book, selected, terms);
  const detail = scenario.quotes.find((l) => l.laneId === detailId);
  const toggle = (id: string) => setSelected(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const complete = selected.length === all.length;
  const reset = () => { setTerms(defaults); setSelected(all); setShowGap(false); };
  const receiptApproval = approvals.find((a) => a.id === receipt?.id);

  return (
    <div className="space-y-3 lg:space-y-4" data-demo="pricing" data-testid="pricing-scenario">
      <ScenarioNote scenario={scenarios.pricing} />
      <Card id="rate-scenario" className="grid min-w-0 scroll-mt-16 lg:grid-cols-[minmax(0,1.7fr)_minmax(288px,1fr)]">
        <div className="min-w-0 px-4 pt-2 lg:p-5 xl:px-6">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h2 className="text-[15px] font-semibold lg:text-sm">Annual revenue change</h2>
            <span className="hidden text-xs text-muted lg:block">{lanesLabel(selected.length)} selected</span>
            <button type="button" onClick={() => document.getElementById("premium-lanes")?.scrollIntoView({ block: "start" })}
              className="flex h-11 items-center gap-0.5 text-[13px] font-medium text-accent lg:hidden">{selected.length} selected <ChevronDown size={14} /></button>
          </div>
          {selected.length ? (
            <>
              <div className="flex flex-wrap items-baseline gap-x-3 lg:mt-2">
                <strong data-testid="pricing-delta" className={cn("text-[30px] leading-tight font-semibold tracking-tight xl:text-[36px]", scenario.delta < 0 && "text-bad")}>{moneyChange(scenario.delta)}</strong>
                <span className={cn("text-[13px] font-medium", scenario.delta >= 0 ? "text-ink-2 lg:text-good" : "text-bad")}>{signed(scenario.laneLift, 1, "%")}<span className="hidden lg:inline"> on selected lanes</span><span className="lg:hidden"> on lanes</span></span>
              </div>
              <FleetPace scenario={scenario} />
              <div className="mt-1 flex flex-col gap-x-5 text-[13px] text-muted lg:flex-row lg:flex-wrap lg:gap-y-1 lg:text-xs">
                <button aria-expanded={showGap} onClick={() => setShowGap(!showGap)} className="inline-flex items-center gap-1 text-accent hover:underline max-lg:order-last max-lg:h-11">
                  Fleet lift <b className="font-semibold">{signed(scenario.fleetLift, 2, "%")}</b> · Goal {config.kpis.revenueLift.min}–{config.kpis.revenueLift.max}%
                  <ChevronDown className={cn("size-3 transition-transform", showGap && "rotate-180")} />
                </button>
                <span className="max-lg:flex max-lg:items-center max-lg:gap-2">Est. lane margin <b className="font-semibold text-ink">{pct(scenario.oldMargin)} → {pct(scenario.newMargin)}</b></span>
              </div>
              {showGap && (
                <div className="mt-3 space-y-1 rounded-lg bg-panel-2 p-3 text-xs text-ink-2">
                  <h3 className="font-semibold text-ink">What it takes to reach the fleet goal</h3>
                  <p>
                    Four weeks of fleet linehaul sales annualize to {usd(scenario.annualFleetRevenue)}.
                    Your scenario brings the total to {usd(scenario.projectedFleetRevenue)}.
                  </p>
                  <p>At unchanged volume, the other {scenario.remainingLanes} lanes would need these average increases per loaded mile.</p>
                  {scenario.gaps.map((gap) => (
                    <div key={gap.goal} className="flex flex-wrap items-center justify-between gap-x-2 border-t border-line pt-1">
                      <span>{gap.goal}% lift</span><span>{usd(gap.shortfall)} remaining</span>
                      <strong>{gap.perMile === undefined ? "No remaining miles" : `+${usd2(gap.perMile)} / mi`}</strong>
                    </div>
                  ))}
                </div>
              )}
              {!compact && <Sensitivity scenario={scenario} value={terms.retainedPct} onChange={(retainedPct) => setTerms({ ...terms, retainedPct })} />}
            </>
          ) : (
            <div className="my-3 flex min-h-28 lg:my-0 lg:mt-4 lg:min-h-48 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-line-strong text-sm text-muted">
              <FleetPace scenario={scenario} />
              Select lanes to compare rates and volume.
              <Button size="sm" className="max-lg:h-11" onClick={() => setSelected(all)}>Select all lanes</Button>
            </div>
          )}
        </div>
        <div className="flex flex-col justify-between gap-2 border-t border-line px-4 pb-4 lg:gap-4 lg:border-t-0 lg:border-l lg:p-5 xl:px-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold"><span className="lg:hidden">Share of sample DAT rate</span><span className="hidden lg:inline">Rate scenario</span></h2>
            <button className="inline-flex items-center gap-1 text-[13px] font-medium text-accent hover:underline max-lg:h-11 lg:text-xs lg:text-muted" onClick={reset}><RotateCcw className="size-3" />Reset</button>
          </div>
          <div>
            <div className="hidden text-xs font-medium text-muted lg:block">Share of sample DAT rate</div>
            <div className="-mt-2 grid grid-cols-3 gap-2 lg:mt-2" role="group" aria-label="Share of sample DAT rate">
              {[95, 100, 105].map((v, i) => (
                <button type="button" key={v} aria-pressed={terms.marketPct === v} onClick={() => setTerms({ ...terms, marketPct: v })}
                  className={cn("rounded-xl border py-1.5 text-[13px] font-medium transition-colors hover:border-accent active:bg-panel-2 lg:rounded-lg lg:py-2 lg:text-xs",
                    terms.marketPct === v ? "border-accent bg-accent-soft text-accent" : "border-line text-ink-2")}>
                  {["Below", "Market", "Premium"][i]}
                  <span className="mt-0.5 block text-sm font-semibold">{v}%</span>
                </button>
              ))}
            </div>
          </div>
          <label className="block max-lg:pt-1">
            <span className="flex items-baseline justify-between gap-2">
              <span className="text-[13px] font-medium text-ink-2 lg:text-xs lg:text-muted">Volume retained</span>
              <span className="text-[15px] font-semibold lg:text-sm">{terms.retainedPct}%</span>
            </span>
            <span className="relative block">
              {compact && selected.length > 0 && <RetentionCurve scenario={scenario} value={terms.retainedPct} />}
              <input type="range" aria-label="Volume retained" aria-valuetext={`${terms.retainedPct}%`} min={80} max={100} step={1} value={terms.retainedPct}
              onChange={(e) => setTerms({ ...terms, retainedPct: Number(e.target.value) })} className={cn("relative block w-full cursor-pointer accent-accent max-lg:h-11 lg:mt-1 max-lg:[&::-webkit-slider-thumb]:scale-125",
                selected.length > 0 && "max-lg:-mt-3")} />
            </span>
            <span className="-mt-2 flex justify-between text-xs text-muted lg:hidden">
              <span>80%</span>
              {selected.length > 0 && <span className={cn(scenario.delta < 0 && "font-medium text-bad")}>Break-even at {pct(scenario.breakEven)}</span>}
              <span>100%</span>
            </span>
          </label>
          <div className="flex flex-wrap items-center justify-between gap-2 max-lg:mt-2">
            <span className="text-[13px] text-muted lg:text-xs">{lanesLabel(eligible.length)} available</span>
            {available.length ? <Button className="max-lg:h-11 max-lg:rounded-xl lg:max-xl:w-full" variant="primary" data-testid="pricing-review" disabled={!eligible.length} onClick={() => setReview(true)}>
              Review scenario <ArrowRight className={icon} />
            </Button> : <Link href="/approvals" className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline max-lg:min-h-11">View decisions <ArrowRight className={icon} /></Link>}
          </div>
        </div>
      </Card>

      {receipt && receiptApproval && (
        <div role="status" className="flex flex-wrap items-center gap-x-3 rounded-xl border border-good/25 bg-good-soft px-4 pt-3 pb-1 text-[13px] text-good lg:gap-3 lg:rounded-lg lg:pb-3">
          <CheckCircle2 className="size-4" />
          <span className="flex-1 max-lg:basis-[calc(100%-2rem)]"><b>{receipt.id}</b> · {receiptApproval.status.replaceAll("_", " ")} in simulation. No rates changed.</span>
          <button className="font-medium hover:underline max-lg:min-h-11" onClick={() => openTrace(receipt.traceId)}>Show work</button>
          <Link className="flex items-center font-medium hover:underline max-lg:ml-auto max-lg:min-h-11" href={`/approvals?review=${receipt.id}`}>Open scenario →</Link>
        </div>
      )}

      <Card id="premium-lanes" className="scroll-mt-16 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-1 px-4 pt-4 lg:gap-3 lg:px-5 lg:pb-4">
          <div className="max-lg:w-full">
            <h2 className="text-base font-semibold lg:text-sm">Premium lanes</h2>
            <p className="mt-0.5 text-xs text-muted">Above {k.minOnTime}% on time and below {k.maxRateIndex}% of the sample rate.<span className="hidden lg:inline"> Click a lane for customer detail.</span></p>
          </div>
          {compact && <label className="flex min-h-11 items-center gap-2 text-[13px] font-medium">
            <input type="checkbox" aria-label="Select all premium lanes" checked={complete}
              ref={(el) => { if (el) el.indeterminate = !complete && selected.length > 0; }}
              onChange={() => setSelected(complete ? [] : all)} className="size-5 accent-accent" />
            All {all.length}
          </label>}
          {available.length > 0 && available.length < all.length && <Button size="sm" className="max-lg:h-11 max-lg:border-none max-lg:px-0 max-lg:text-[13px] max-lg:text-accent" onClick={() => setSelected(available)}>Select {available.length} without proposals</Button>}
        </div>
        {compact ? (
          <>
            <ul className="divide-y divide-line border-y border-line">
              {scenario.quotes.map(l => {
                const on = selected.includes(l.laneId);
                const draft = covered.get(l.laneId);
                return (
                  <li key={l.laneId} className="flex items-stretch">
                    <label className="flex w-11 shrink-0 items-center justify-center pl-2">
                      <input type="checkbox" aria-label={`Include ${l.lane}`} checked={on} onChange={() => toggle(l.laneId)} className="size-5 accent-accent" />
                    </label>
                    <button type="button" aria-label={`Inspect ${l.lane}`} onClick={() => setDetailId(l.laneId)}
                      className="flex min-w-0 flex-1 items-center gap-0.5 py-3 pr-2 text-left active:bg-panel-2">
                      <span className="min-w-0 flex-1 space-y-1">
                        <span className={cn("flex flex-wrap items-center justify-between gap-x-1 text-[15px] font-medium", !on && "text-muted")}>
                          <span>{l.originHub} → {l.destination}</span>
                          <span className={cn("text-[13px] font-semibold min-[390px]:text-sm", on && l.delta < 0 && "text-bad")}>{on ? moneyChange(l.delta) : "—"}</span>
                        </span>
                        <span className="flex flex-wrap items-center justify-between gap-x-1 text-xs text-muted">
                          <span>{usd2(l.revenuePerMile)} → {usd2(l.proposedRate)}/mi</span>
                          {draft ? <span className="font-medium">{draft.status === "approved" ? "Simulated approval" : "In review"}</span> : <span>{pct(l.onTime4wk)} on time</span>}
                        </span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted" />
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-2 p-4">
              <button className="min-h-11 text-left" onClick={() => document.getElementById("rate-scenario")?.scrollIntoView({ block: "start" })}>
                <span className="block text-xs text-accent">Edit {lanesLabel(selected.length)} ↑</span>
                <span className={cn("block text-base font-semibold", scenario.delta < 0 && "text-bad")}>{moneyChange(scenario.delta)}<span className="text-xs font-normal text-muted"> / yr</span></span>
              </button>
              {available.length ? <Button className="h-11 rounded-xl" disabled={!eligible.length} onClick={() => setReview(true)}>Review {lanesLabel(eligible.length)} <ArrowRight className={icon} /></Button>
                : <Link href="/approvals" className="text-sm font-medium text-accent">View decisions →</Link>}
            </div>
          </>
        ) : <div className="overflow-x-auto">
          <table className="w-full text-right text-[13px] whitespace-nowrap">
            <thead className="border-t border-line bg-panel-2 text-xs text-muted">
              <tr className="[&>th]:px-2 [&>th]:py-2.5 [&>th]:font-medium">
                <th className="w-11 pl-4! text-center">
                  <input type="checkbox" aria-label="Select all premium lanes" checked={complete}
                    ref={(el) => { if (el) el.indeterminate = !complete && selected.length > 0; }}
                    onChange={() => setSelected(complete ? [] : all)} className="size-3.5 cursor-pointer align-middle accent-accent" />
                </th>
                <th className="text-left">Contract lane</th>
                <th>On time</th><th className="hidden xl:table-cell">Rate index</th><th>Current</th><th>Sample / mi</th><th>Quote / mi</th>
                <th>Annual change</th><th aria-label="Details" />
              </tr>
            </thead>
            <tbody>
              {scenario.quotes.map((l) => {
                const on = selected.includes(l.laneId);
                const draft = covered.get(l.laneId);
                return (
                  <tr key={l.laneId} onClick={() => setDetailId(l.laneId)}
                    className={cn("group cursor-pointer border-t border-line text-ink-2 transition-colors hover:bg-panel-2 [&>td]:px-2 [&>td]:py-3", !on && "text-muted")}>
                    <td className="pl-4! text-center" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" aria-label={`Include ${l.lane}`} checked={on} onChange={() => toggle(l.laneId)} className="size-3.5 cursor-pointer align-middle accent-accent" />
                    </td>
                    <td className="text-left">
                      <button className={cn("inline-flex items-center gap-1.5 font-medium group-hover:text-accent", on && "text-ink")} aria-label={`Inspect ${l.lane}`}>
                        {l.originHub} <ArrowRight className="size-3.5 text-muted" /> {l.destination}
                      </button>
                      {draft && <span title={draft.id} className="ml-2 inline-block rounded bg-panel-2 px-1.5 py-0.5 text-[10px] font-medium text-muted">{draft.status === "approved" ? "Simulated approval" : "In review"}</span>}
                    </td>
                    <td>{pct(l.onTime4wk)}</td>
                    <td className="hidden xl:table-cell">{l.rateIndex.toFixed(1)}</td>
                    <td>{usd2(l.revenuePerMile)}</td><td>{usd2(l.marketRate)}</td>
                    <td className={cn("font-semibold", on && "text-accent")}>{usd2(l.proposedRate)}</td>
                    <td className={cn("font-semibold", on && (l.delta >= 0 ? "text-good" : "text-bad"))}>{on ? moneyChange(l.delta) : "—"}</td>
                    <td className="pr-4!"><ChevronRight className="ml-auto size-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent" /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-line px-4 py-3 text-xs text-muted lg:px-5">
          <SystemChip id="mcleod" /><SystemChip id="dat" /><SystemChip id="onprem_sql" />
          <span className="lg:ml-auto">Gap to sample rates before rounding · <b className="font-semibold text-ink">{usd(book.marketGap)}/yr</b></span>
        </div>
      </Card>

      <div className="flex flex-wrap items-start justify-between gap-4 text-xs text-muted">
        <p className="max-w-2xl leading-relaxed">Quotes round to cents. Annual projections repeat four weeks of loaded miles 13 times. The sample cost ledger puts month-to-date costs at {usd2(book.cpm)}/mi across all miles, including empty trips. Costs stay fixed if volume falls.</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {directorBySlug("pricing")?.agents.map((a) => <button key={a.id} className="inline-flex items-center gap-1 hover:text-accent max-lg:min-h-11 max-lg:text-[13px]" onClick={() => setAgent(a.id)}>{a.name}<ArrowUpRight className="size-3" /></button>)}
        </div>
      </div>
      <AgentPanel agentId={agent} onClose={() => setAgent(null)} />
      {detail && <LanePanel quote={detail} included={selected.includes(detail.laneId)} toggle={() => toggle(detail.laneId)} onClose={() => setDetailId(undefined)} />}
      {review && <ReviewPanel scenario={priceScenario(book, eligible, terms)} terms={terms} excluded={selected.length - eligible.length}
        onClose={() => setReview(false)} onQueued={(request) => { setReceipt(request); setReview(false); }} />}
    </div>
  );
}

/** The volume slider and bars share the same 80–100% scale on touch screens. */
function RetentionCurve({ scenario, value }: { scenario: PriceScenario; value: number }) {
  const points = scenario.sensitivity;
  const high = Math.max(0, ...points.map(p => p.delta));
  const low = Math.min(0, ...points.map(p => p.delta));
  const scale = 100 / (high - low || 1);
  return (
    <span aria-hidden className="relative mx-0.5 mt-2 flex h-10 gap-[3px] lg:hidden">
      <span className="absolute inset-x-0 border-t border-line-strong" style={{ top: high * scale + "%" }} />
      {points.map(p => (
        <span key={p.retention} className={cn("relative min-h-px flex-1 rounded-[2px] motion-safe:transition-all",
          p.delta < 0 ? "bg-bad/45" : "bg-muted/30",
          value === p.retention && (p.delta < 0 ? "bg-bad" : "bg-accent"))}
          style={{ top: (high - Math.max(0, p.delta)) * scale + "%", height: Math.abs(p.delta) * scale + "%" }} />
      ))}
    </span>
  );
}

/** One bar per percentage point. The slider provides the same action for keyboard users. */
function Sensitivity({ scenario, value, onChange }: { scenario: PriceScenario; value: number; onChange: (n: number) => void }) {
  const [hover, setHover] = useState<number>();
  const points = scenario.sensitivity;
  const high = Math.max(0, ...points.map((p) => p.delta));
  const low = Math.min(0, ...points.map((p) => p.delta));
  const span = high - low || 1;
  const zero = high / span * 100;
  const active = hover === undefined ? undefined : points.find((p) => p.retention === hover);
  return (
    <div className="mt-5 hidden border-t border-line pt-3 lg:block">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <span className={caption}>Annual change by volume retained</span>
        <span className="text-xs font-medium">
          {active ? `${active.retention}% retained · ${moneyChange(active.delta)}` : `Break-even at ${pct(scenario.breakEven)}`}
        </span>
      </div>
      <div className="relative mt-3 ml-14 flex h-[94px] gap-0.5 sm:gap-1" onMouseLeave={() => setHover(undefined)}>
        <div className="absolute inset-y-0 -left-14 w-12 text-right text-[10px] leading-none text-muted" aria-hidden>
          <span className="absolute top-0 right-0">{axisMoney.format(high)}</span>
          {zero > 18 && zero < 82 && <span className="absolute right-0 -translate-y-1/2" style={{ top: `${zero}%` }}>$0</span>}
          <span className="absolute right-0 bottom-0">{axisMoney.format(low)}</span>
        </div>
        <div className="absolute inset-x-0 border-t border-line-strong" style={{ top: `${zero}%` }} />
        {points.map((p) => {
          const selected = value === p.retention;
          const y = zero - p.delta / span * 100;
          return (
            <button key={p.retention} type="button" tabIndex={-1} aria-pressed={selected}
              aria-label={`Retain ${p.retention}% of volume, ${moneyChange(p.delta)} per year`}
              onMouseEnter={() => setHover(p.retention)} onClick={() => onChange(p.retention)}
              className="group relative h-full min-w-0 flex-1 rounded-sm hover:bg-panel-2">
              <span className={cn("absolute inset-x-0 min-h-px opacity-55 group-hover:opacity-100 motion-safe:transition-all motion-safe:duration-300",
                p.delta < 0 ? "rounded-b-[3px] bg-bad/55" : "rounded-t-[3px] bg-accent/60",
                selected && (p.delta < 0 ? "bg-bad opacity-100" : "bg-accent opacity-100"))}
                style={{ top: `${Math.min(y, zero)}%`, height: `${Math.abs(y - zero)}%` }} />
            </button>
          );
        })}
      </div>
      <div className="mt-1.5 ml-14 flex justify-between text-[11px] text-muted">{[80, 85, 90, 95, 100].map((p) => <span key={p}>{p}%</span>)}</div>
    </div>
  );
}

function LanePanel({ quote, included, toggle, onClose }: { quote: LaneQuote; included: boolean; toggle: () => void; onClose: () => void }) {
  const { data } = useData(`pricing-lane-${quote.laneId}`, (role) => laneEvidence(role, quote.laneId));
  const openTrace = useSession((s) => s.openTrace);
  const history = quote.marketHistory.map((market, i, list) => ({
    label: dayLabel(weekRange(list.length - i - 1).toDay), market,
  }));
  const axis = { fontSize: 11, fill: "var(--muted)" };
  return (
    <Sheet open onOpenChange={(v) => !v && onClose()} title={`${quote.originHub} → ${quote.destination}`}
      description={`${num(quote.loads4wk)} loads over four weeks · ${pct(quote.onTime4wk)} on time`} testId="pricing-lane">
      <div className="space-y-5 p-4 lg:space-y-6 lg:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className={caption}>Annual change<span className="hidden lg:inline"> under this scenario</span></p>
            <p className={cn("mt-1 text-2xl font-semibold tracking-tight", quote.delta < 0 ? "text-bad" : "text-ink")}>{moneyChange(quote.delta)}</p>
          </div>
          <Button className="max-lg:h-11 max-lg:rounded-xl" onClick={toggle} aria-pressed={included}>{included && <Check className={icon} />}{included ? <span>Remove<span className="hidden lg:inline"> from scenario</span></span> : "Add to scenario"}</Button>
        </div>
        <section>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">Rates per loaded mile</h3>
            <SystemChip id="dat" />
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3.5 bg-accent" />Sample DAT {usd2(quote.marketRate)}</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-3.5 border-t border-dashed border-muted" />Current {usd2(quote.revenuePerMile)}</span>
            <span className="font-semibold">Quote {usd2(quote.proposedRate)}</span>
          </div>
          <div className="mt-4 h-40">
            <ResponsiveContainer>
              <LineChart data={history} margin={{ top: 5, right: 18, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--grid)" />
                <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={18} />
                <YAxis width={43} tick={axis} tickLine={false} axisLine={false} domain={["auto", "auto"]} tickFormatter={(v) => usd2(Number(v))} />
                <ReferenceLine y={quote.revenuePerMile} ifOverflow="extendDomain" stroke="var(--muted)" strokeDasharray="4 3" />
                <Line name="Sample DAT" dataKey="market" stroke="var(--accent)" strokeWidth={2.25} type="monotone" dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
                <Tooltip contentStyle={{ background: "var(--panel)", borderColor: "var(--line)", borderRadius: 8, fontSize: 12 }} formatter={(v) => usd2(Number(v))} labelFormatter={(v) => `Week ending ${v}`} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="rounded-lg border border-line px-4 py-1 text-[13px]">
          {[
            ["Practical route · PC Miler", data ? `${num(data.miles)} mi` : "…"],
            ["Rate index · sample = 100", quote.rateIndex.toFixed(1)],
            ["Empty miles · 4 weeks", pct(quote.emptyPct4wk)],
            ["Annual revenue", `${usd(quote.baseline)} → ${usd(quote.projected)}`],
            ["Estimated annual operating cost", usd(quote.annualCost)],
            ["Estimated margin", `${pct(quote.oldMargin)} → ${pct(quote.newMargin)}`],
          ].map(([label, number]) => <div key={label} className="flex flex-wrap items-center justify-between gap-1 border-b border-line py-2.5 last:border-0"><span className="text-muted">{label}</span><b className="font-medium">{number}</b></div>)}
        </section>
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold">Customers by load share</h3>
            <SystemChip id="mcleod" />
          </div>
          {!data ? <Skeleton className="h-28" /> : (
            <>
              <ul className="space-y-4">
                {data.customers.map((c) => (
                  <li key={c.name}>
                    <div className="flex flex-wrap justify-between gap-1 text-[13px]"><span className="font-medium">{c.name}</span><span>{pct(c.share)}</span></div>
                    <div className="my-1 h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-accent" style={{ width: `${c.share}%` }} /></div>
                    <div className="text-xs text-muted">{num(c.count)} loads · {pct(c.onTime)} on time</div>
                  </li>
                ))}
              </ul>
              <button onClick={() => { onClose(); openTrace(data.traceId); }} className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium max-lg:min-h-11 lg:mt-5 lg:text-xs text-accent hover:underline"><FileSearch className={icon} />Show customer and mileage inputs</button>
            </>
          )}
        </section>
      </div>
    </Sheet>
  );
}

function ReviewPanel({ scenario, terms, excluded, onClose, onQueued }: {
  scenario: PriceScenario; terms: PricingTerms; excluded: number; onClose: () => void;
  onQueued: (request: { traceId: string; id: string }) => void;
}) {
  const [busy, setBusy] = useState(false);
  const role = useSession((s) => s.role);
  const queue = async () => {
    setBusy(true);
    try {
      const receipt = await queuePrices(role, scenario.included.map((l) => l.laneId), terms);
      onQueued(receipt);
      toast.success(`${receipt.id} queued for simulated review. No rates changed.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not queue the proposal.");
      setBusy(false);
    }
  };
  return (
    <Sheet open onOpenChange={(v) => !v && onClose()} title="Review rate scenario" testId="pricing-proposal"
      description={`${terms.marketPct}% of sample DAT · ${terms.retainedPct}% of volume retained`}>
      <div className="space-y-4 p-4 lg:space-y-5 lg:p-5">
        <ScenarioNote scenario={scenarios.pricing} />
        {excluded > 0 && <p className="rounded-lg border border-line bg-panel-2 p-3 text-[13px] text-ink-2">
          Excluding {lanesLabel(excluded)} already in review or approved in the simulation. Figures cover only the remaining lanes.
        </p>}
        <div>
          <div className={caption}>Annual change for {lanesLabel(scenario.included.length)}</div>
          <div className={cn("mt-1 text-3xl font-semibold tracking-tight", scenario.delta < 0 && "text-bad")}>{moneyChange(scenario.delta)}</div>
          <FleetPace scenario={scenario} review />
          <div className="mt-1 text-[13px] text-muted">Est. margin {pct(scenario.oldMargin)} → {pct(scenario.newMargin)} · Break-even at {pct(scenario.breakEven)}</div>
          <p className="mt-2 text-xs leading-relaxed text-muted">Annual linehaul for these lanes moves from {usd(scenario.baseline)} to {usd(scenario.projected)}. The model repeats four weeks of mileage 13 times and holds costs fixed at {usd(scenario.cost)}.</p>
        </div>
        <ul className="divide-y divide-line border-y border-line">
          {scenario.included.map((l) => (
            <li key={l.laneId} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div><div className="font-medium">{l.originHub} → {l.destination}</div><p className="mt-0.5 text-xs text-muted">{usd2(l.revenuePerMile)} → {usd2(l.proposedRate)} per loaded mile</p></div>
              <span className={cn("text-[13px] font-semibold", l.delta < 0 ? "text-bad" : "text-good")}>{moneyChange(l.delta)}</span>
            </li>
          ))}
        </ul>
        {scenario.included.some((q) => q.delta < 0) && (
          <div className="flex gap-2 rounded-lg bg-warn-soft p-3 text-[13px] text-warn">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            Some lanes lose revenue at this volume. Check the assumptions before requesting a decision.
          </div>
        )}
        <p className="flex gap-2 text-[13px] text-ink-2">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" />The CEO can review this scenario in Approvals. McLeod and customers receive nothing.
        </p>
        <div className="flex flex-wrap justify-end gap-2 max-lg:[&>button]:h-11 max-lg:[&>button]:rounded-xl max-lg:[&>button]:px-3">
          <Button disabled={busy} onClick={onClose}>Back<span className="hidden lg:inline">to scenario</span></Button>
          <Button data-testid="pricing-queue" disabled={busy || !scenario.included.length} variant="primary" onClick={queue}>Queue simulation <ArrowRight className={icon} /></Button>
        </div>
      </div>
    </Sheet>
  );
}
