"use client";

import { ArrowUpRight, CalendarDays, Fuel, LockKeyhole, Satellite, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ApprovalCard } from "@/components/approvals/ApprovalCard";
import { AnswerTableView, DeniedCard, RichText, StatusBadge, SystemChip } from "@/components/shared/bits";
import { useCompact } from "@/components/shared/useCompact";
import { Card, SectionTitle, SegTabs, Skeleton } from "@/components/ui";
import { config } from "@/lib/config";
import { financeDesk, readPayroll } from "@/lib/departmentSelectors";
import { num, pct, usd, usd2 } from "@/lib/format";
import { sum } from "@/lib/kpi";
import { dieselSensitivity, receiptTotal } from "@/lib/kpi/department";
import { COST_CATEGORIES, COST_LABELS } from "@/lib/kpi/derive";
import { useApprovalsStore } from "@/lib/store/approvals";
import { dayLabel, formatDateTime, formatTime } from "@/lib/time";
import { useData } from "@/lib/useData";
import { cn } from "@/lib/utils";
import styles from "./Department.module.css";
import { columns, Desk, DetailRow, field, MapLink, Metrics, Range, TraceButton, type Props } from "./Common";

type View = Awaited<ReturnType<typeof financeDesk>>["view"];

function CardReview({ view, unit }: { view: View; unit: string | null }) {
  const compact = useCompact("(max-width: 1023px)");
  const { checks, fuel, tolls } = view;
  const cards = Array.from(new Map(fuel.transactions.map(t => [t.cardId, t.unit]))).sort((a, b) => a[1].localeCompare(b[1]));
  const [search, setSearch] = useState("");
  const [card, setCard] = useState(() => (unit ? cards.find(c => c[1] === unit)?.[0] : checks[0]?.flag.cardId ?? cards[0]?.[0]) ?? "");
  const searchTerm = search.trim().toLowerCase();
  // A four-digit unit number can also be the suffix of a different truck’s card.
  const matches = cards.filter(([id, truck]) => `${id} ${truck}`.toLowerCase().includes(searchTerm))
    .sort((a, b) => Number(b[1] === searchTerm) - Number(a[1] === searchTerm));
  const check = checks.find(c => c.flag.cardId === card);
  const approval = useApprovalsStore(s => s.approvals.find(a => a.directorSlug === "finance" && (a.args as { cardId?: string })?.cardId === card));
  const receipts = fuel.transactions.filter(t => t.cardId === card).reverse();
  const currentUnit = receipts[0]?.unit;
  const toll = tolls.units.find(t => t.unit === currentUnit);
  const picker = (
        <div className="flex flex-wrap items-center justify-between gap-2 lg:mb-3">
          <span className="text-[13px] font-semibold max-lg:hidden">{currentUnit ? `Unit ${currentUnit} · ${card}` : "No vehicle selected"}</span>
          <div className="relative min-w-36 flex-1" onBlur={e => {
            if (!e.currentTarget.contains(e.relatedTarget)) setSearch("");
          }}>
            <input type="search" className={cn(field, "w-full")} aria-label="Search unit or card" placeholder="Find unit or card" value={search}
              onChange={e => setSearch(e.target.value)} onKeyDown={e => {
                if (e.key === "Escape") setSearch("");
                if (e.key === "Enter" && searchTerm && matches.length) { setCard(matches[0][0]); setSearch(""); }
              }} />
            {searchTerm && (
              <div className="absolute top-full right-0 z-10 mt-1 max-h-56 w-full lg:w-60 lg:max-w-[70vw] divide-y divide-line overflow-auto rounded-lg border border-line bg-panel shadow-xl">
                {matches.length ? matches.map(([id, u]) => (
                  <button key={id} type="button" onMouseDown={e => e.preventDefault()} onClick={() => { setCard(id); setSearch(""); }}
                    className="block w-full px-3 py-3 text-left text-[15px] font-medium lg:text-xs hover:bg-accent-soft focus-visible:bg-accent-soft">
                    Unit {u} · {id}{checks.some(c => c.flag.cardId === id) && <span className="ml-1 text-warn">Flagged</span>}
                  </button>
                )) : <p className="p-3 text-xs text-muted">No matching card activity.</p>}
              </div>
            )}
          </div>
        </div>
  );
  const pair = check?.flag.txnIds.flatMap(id => receipts.filter(r => r.id === id)) ?? [];
  return (
    <div className={columns}>
      {compact && picker}
      <Card className="min-w-0 p-4 xl:p-5">
        <SectionTitle title="Receipt check" right={<div className="flex flex-wrap gap-1"><SystemChip id="wex" /><SystemChip id="samsara" /></div>} />
        {check ? (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="text-[13px] font-semibold">{card}</span>
              <StatusBadge status="watch" label={`Two fills · ${check.flag.minutesApart} minutes apart`} />
            </div>
            <ol className="relative ml-3 border-l border-dashed border-line-strong pl-5">
              {pair.map(t => (
                <li key={t.id} className="relative pb-5">
                  <span className="absolute -left-[33px] flex size-6 items-center justify-center rounded-full border border-line-strong bg-panel text-muted"><Fuel size={12} /></span>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs text-muted">{formatDateTime(t.at)} ET</div>
                      <div className="mt-1 text-base font-semibold">{t.location}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-semibold">{usd2(receiptTotal(t))}</div>
                      <div className="mt-1 text-xs text-muted">{num(t.gallons, 1)} gal × {usd(t.pricePerGallon, 3)}</div>
                    </div>
                  </div>
                </li>
              ))}
              <li className="relative">
                <span className="absolute -left-[33px] flex size-6 items-center justify-center rounded-full bg-accent text-accent-ink"><Satellite size={13} /></span>
                <div className="text-xs font-medium text-accent">Truck position at the second fill</div>
                <p className="mt-1 text-sm text-ink-2">
                  {check.vehicle ? <>Unit {check.vehicle.unit} reported <strong>{check.vehicle.location}</strong> at {formatTime(check.vehicle.lastPingAt)} ET.</> : "No location was available."}
                  {" "}Ask the hub manager to match both receipts to the vehicles before taking action.
                </p>
              </li>
            </ol>
            {approval && <ul className="mt-5"><ApprovalCard a={approval} compact /></ul>}
          </>
        ) : (
          <div className="space-y-3 py-4 text-sm text-ink-2">
            <ShieldCheck className="text-accent" />
            <p>{currentUnit ? `No paired fills flagged for ${card} in the last seven days.` : `No purchases found for this unit in the last seven days.`}</p>
            <p className="text-xs text-muted">Review rule · Same card, different locations, less than one hour apart.</p>
          </div>
        )}
        {checks.filter(c => c.flag.cardId !== card).map(c => (
          <button type="button" className="mt-3 block text-sm font-semibold text-accent hover:underline" key={c.flag.cardId}
            onClick={() => { setCard(c.flag.cardId); setSearch(""); }}>Review flagged card {c.flag.cardId} →</button>
        ))}
      </Card>
      <Card className="min-w-0 p-4 xl:p-5">
        <SectionTitle title="Card history" sub={`${dayLabel(-7)} – ${dayLabel(-1)} · Eastern time`} />
        {!compact ? picker : <p className="text-[15px] font-semibold">{currentUnit ? `Unit ${currentUnit} · ${card}` : "No vehicle selected"}</p>}
        <div className="my-3 divide-y divide-line border-y border-line">
          {receipts.map(t => (
            <div className="flex items-center justify-between gap-2 py-3 text-[15px] lg:py-2.5 lg:text-[13px]" key={t.id}>
              <div>
                <div className="font-medium text-ink">{t.location}
                  {check?.flag.txnIds.includes(t.id) && <span className="ml-1.5 rounded bg-warn-soft px-1.5 py-0.5 text-[10px] text-warn">Check</span>}
                </div>
                <div className="mt-0.5 text-xs text-muted lg:text-[11px]">{formatDateTime(t.at)} · {t.id}</div>
              </div>
              <div className="text-right font-medium">{usd2(receiptTotal(t))}<div className="text-xs font-normal text-muted">{num(t.gallons, 1)} gal</div></div>
            </div>
          ))}
        </div>
        {currentUnit && <>
          <dl className="mb-4 space-y-2">
            <DetailRow label="Fuel purchases">{usd2(sum(receipts, receiptTotal))}</DetailRow>
            {toll && <DetailRow label="PrePass tolls">{usd(toll.tolls)}</DetailRow>}
          </dl>
          <MapLink unit={currentUnit} />
        </>}
      </Card>
    </div>
  );
}

function FuelRisk({ view }: { view: View }) {
  const [cents, change] = useState(20);
  const { summary } = view.fuel;
  const projection = dieselSensitivity(summary.gallons, summary.avgPricePerGallon, view.costs.perMile.fuel, view.costs.cpm, cents);
  if (!projection) return null;
  return (
    <Card className="grid grid-cols-2 items-start gap-x-3 gap-y-4 p-4 lg:grid-cols-[1.4fr_1fr_1fr] lg:items-center lg:gap-x-8 xl:p-5">
      <div className="max-lg:col-span-2">
        <SectionTitle title="Diesel price scenario" />
        <Range label="Price change per gallon" min={-50} max={50} step={5} value={cents} display={`${cents > 0 ? "+" : ""}${cents}¢`} onChange={change} />
      </div>
      <div>
        <p className="text-xs text-muted">Weekly fuel cost change</p>
        <p aria-live="polite" className="my-1 text-2xl font-semibold tracking-tight">{cents > 0 ? "+" : ""}{usd(projection.weekDelta)}</p>
        <p className="text-xs text-ink-2">{num(summary.gallons)} gal at {usd(projection.projectedPrice, 3)} each</p>
      </div>
      <div>
        <p className="text-xs text-muted">Projected cost per mile</p>
        <p className={cn("my-1 text-2xl font-semibold tracking-tight", projection.projectedCost > config.kpis.costPerMile.baseline && "text-warn")}>{usd2(projection.projectedCost)}</p>
        <p className="text-xs text-ink-2">Baseline {usd2(config.kpis.costPerMile.baseline)}</p>
      </div>
      <p className="col-span-2 border-t border-line pt-3 text-xs text-muted lg:col-span-3">
        Holds gallons and other costs steady. Uses the last seven days of WEX prices to estimate fuel volume per mile from this month’s ledger. Excludes fuel surcharges.
      </p>
    </Card>
  );
}

function Spending({ view }: { view: View }) {
  const { days, costs, benchmark, fuel } = view;
  const [active, select] = useState(days[days.length - 1].day);
  const point = days.find(d => d.day === active)!;
  const max = Math.max(1, ...days.map(d => d.spend));
  return (
    <>
      <FuelRisk view={view} />
      <div className={columns}>
        <Card className="min-w-0 p-4 xl:p-5">
          <SectionTitle title="Daily fuel spend" sub="Select a day to see purchase volume." right={<SystemChip id="wex" />} />
          <div aria-live="polite" className="flex flex-wrap items-baseline gap-x-3 text-xs text-muted">
            <span>{dayLabel(point.day)}</span><span className="text-xl font-semibold text-ink">{usd(point.spend)}</span>
            <span>{num(point.gallons)} gal · {num(point.count)} receipts</span>
          </div>
          <div className="my-4 flex items-end gap-1 sm:gap-2">
            {days.map((d, i) => (
              <button key={d.day} type="button" aria-pressed={d.day === active} aria-label={`${dayLabel(d.day)}, ${usd(d.spend)}`} onClick={() => select(d.day)} className="group min-w-0 flex-1">
                <span className="flex h-36 items-end overflow-hidden rounded bg-panel-2">
                  <span style={{ height: `${100 * d.spend / max}%`, animationDelay: `${i * 35}ms` }} className={cn(styles.bar, "block w-full rounded-t transition-colors group-hover:bg-accent/70", d.day === active ? "bg-accent" : "bg-line-strong")} />
                </span>
                <span className={cn("mt-1.5 block text-[11px]", d.day === active ? "font-semibold text-accent" : "text-muted")}>{dayLabel(d.day)}</span>
              </button>
            ))}
          </div>
          <dl className="space-y-2 border-t border-line pt-3">
            <DetailRow label="Fleet average per gallon">{usd(fuel.summary.avgPricePerGallon, 3)}</DetailRow>
            {benchmark && <DetailRow label="DOE (eia) national diesel">{usd(benchmark.national, 3)}</DetailRow>}
          </dl>
        </Card>
        <Card className="min-w-0 p-4 xl:p-5">
          <SectionTitle title="Operating ledger" sub={`Month to date · ${num(costs.miles)} mi`} right={<SystemChip id="onprem_sql" />} />
          <div className="my-4 flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-xl font-semibold">{usd(costs.total)}</span><span className="text-xs text-muted">{usd2(costs.cpm)} per mile</span>
          </div>
          <div className="space-y-3">
            {COST_CATEGORIES.map(c => (
              <div key={c}>
                <div className="mb-1.5 flex justify-between text-xs text-ink-2"><span>{COST_LABELS[c]}</span><strong className="text-ink">{usd(costs.perMile[c], 3)}</strong></div>
                <div className="h-1.5 overflow-hidden rounded-full bg-panel-2"><div className="h-full rounded-full" style={{ width: `${100 * costs.perMile[c] / (costs.cpm || 1)}%`, backgroundColor: "var(--muted)" }} /></div>
              </div>
            ))}
          </div>
          <Link href="/directors/operations?tab=cost#kpis" className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">Compare with last month<ArrowUpRight size={13} /></Link>
        </Card>
      </div>
    </>
  );
}

function Payroll() {
  const compact = useCompact("(max-width: 1023px)");
  const { data } = useData("desk:payroll", readPayroll);
  if (!data) return <Skeleton className="h-48" />;
  return (
    <Card className="space-y-4 p-5">
      <SectionTitle title="Department payroll" sub="CONTPAQ i · Restricted to CEO" right={<TraceButton id={data.id} label="Payroll source" />} />
      {data.denied ? <DeniedCard denied={data.denied} /> : <>
        <RichText text={data.answer} />
        {data.table && (compact ? (
          <ul className="divide-y divide-line border-t border-line">
            {data.table.rows.map(([name, count, total]) => (
              <li key={name} className="flex items-center justify-between gap-3 py-3 text-[15px] font-medium">
                <div>{name}<p className="mt-0.5 text-[13px] font-normal text-muted">{count} employees</p></div>
                <span>{total}</span>
              </li>
            ))}
          </ul>
        ) : <AnswerTableView table={data.table} />)}
      </>}
    </Card>
  );
}

export function Finance({ director }: Props) {
  const compact = useCompact("(max-width: 1023px)");
  const params = useSearchParams();
  const [tab, setTab] = useState(params.get("tab") === "spending" ? "spending" : "review");
  const { data } = useData("desk:finance", financeDesk);
  const v = data?.view;
  return (
    <Desk director={director} traceId={data?.traceId} sub="Review fuel exceptions, operating costs and department payroll.">
      {v && <>
        <Metrics items={[
          ["Cost per mile", usd2(v.costs.cpm), `MTD · ${usd2(config.kpis.costPerMile.baseline)} baseline`, v.costs.cpm > config.kpis.costPerMile.baseline ? "warn" : undefined],
          ["Fuel spend", usd(v.fuel.summary.spend), `${num(v.fuel.summary.transactions)} receipts · 7 days`],
          [compact ? "Fuel compliance" : "Fuel plan compliance", pct(v.compliance), compact ? "Xpert Fuel · fleet" : "Xpert Fuel · fleet average"],
          ["Tolls", usd(v.tolls.totalTolls), "PrePass · 7 days"],
        ]} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SegTabs label="Finance view" value={tab} onChange={setTab} tabs={[
            { id: "review", label: "Card review" }, { id: "spending", label: "Spending" }, { id: "payroll", label: "Payroll" },
          ]} />
          <span className="hidden items-center gap-1.5 text-xs text-muted lg:inline-flex">
            {tab === "payroll" ? <><LockKeyhole size={13} />Department totals only</> : <><CalendarDays size={13} />Fuel and tolls · {dayLabel(-7)} – {dayLabel(-1)}</>}
          </span>
        </div>
        <div hidden={tab !== "review"}><CardReview view={v} unit={params.get("unit")} /></div>
        <div hidden={tab !== "spending"} className="space-y-4"><Spending view={v} /></div>
        {tab === "payroll" && <Payroll />}
      </>}
    </Desk>
  );
}
