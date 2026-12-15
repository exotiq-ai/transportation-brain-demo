"use client";

import { ArrowRight, ArrowUpRight, ChevronDown, ChevronRight, FileSearch, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useCompact } from "@/components/shared/useCompact";
import { SystemChip } from "@/components/shared/bits";
import { Button, Card, Sheet, Skeleton } from "@/components/ui";
import { loadBusiness } from "@/lib/business";
import { num, pct, signed, usd } from "@/lib/format";
import { formatPace, fourWeekPeriods } from "@/lib/kpi/linehaul";
import type { Account, BusinessView } from "@/lib/kpi/business";
import { useSession } from "@/lib/store/session";
import { dayLabel } from "@/lib/time";
import { useData } from "@/lib/useData";
import { cn } from "@/lib/utils";

const dollarsDelta = (value: number) => `${value > 0 ? "+" : ""}${usd(value)}`;
const windowLabel = `${dayLabel(-28)} – ${dayLabel(-1)}`;
const series = {
  revenue: { title: "Sales", name: "Linehaul sales" },
  contribution: { title: "Contribution", name: "Est. contribution" },
  operatingRatio: { title: "Ratio", name: "Operating ratio" },
};
type Metric = keyof typeof series;
const axis = { fontSize: 11, fill: "var(--muted)" };
const link = "inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline max-lg:min-h-11 max-lg:text-[13px]";
const label = "text-xs font-medium text-muted";

export function Business() {
  const role = useSession((s) => s.role);
  return role === "ceo" ? <BusinessContent /> : null;
}

function BusinessContent() {
  const { data } = useData("business-performance", loadBusiness);
  const openTrace = useSession((s) => s.openTrace);
  const [active, setActive] = useState<Account>();
  const [metric, setMetric] = useState<Metric>("revenue");
  if (!data)
    return (
      <div className="space-y-4">
        <Skeleton className="h-24" />
        <Skeleton className="h-72" />
        <Skeleton className="h-56" />
      </div>
    );
  const { view, traceId } = data;
  const { last, current, deltas } = view;
  const cards: { title: string; value: string; delta: string; good: boolean; sub: string; metric: Metric }[] = [
    {
      title: "Weekly linehaul sales",
      value: usd(last.revenue),
      delta: signed(deltas.sales, 1, "%"),
      good: deltas.sales >= 0,
      sub: "vs. last week",
      metric: "revenue",
    },
    {
      title: "Four-week sales",
      value: usd(current.revenue),
      delta: signed(deltas.trend, 1, "%"),
      good: deltas.trend >= 0,
      sub: "vs. prior 4 weeks",
      metric: "revenue",
    },
    {
      title: "Est. contribution · 4 wk",
      value: usd(current.contribution),
      delta: dollarsDelta(deltas.contribution),
      good: deltas.contribution >= 0,
      sub: "vs. prior 4 weeks",
      metric: "contribution",
    },
    {
      title: "Operating ratio · 4 wk",
      value: pct(current.operatingRatio),
      delta: signed(deltas.operatingRatio, 1, " pts"),
      good: deltas.operatingRatio <= 0,
      sub: "vs. prior 4 weeks",
      metric: "operatingRatio",
    },
  ];
  return (
    <div className="reveal space-y-3 pb-5 lg:space-y-4" data-demo="business" data-testid="business-performance">
      <Card className="overflow-hidden">
        <SalesPace view={view} onSources={() => openTrace(traceId)} />
        <div className="grid grid-cols-2 border-t border-line md:grid-cols-4">
          {cards.map((c, i) => (
            <button
              key={c.title}
              onClick={() => setMetric(c.metric)}
              title={`Chart ${series[c.metric].name.toLowerCase()}`}
              className={cn(
                "group flex flex-col px-3 py-3 text-left transition-colors hover:bg-panel-2 focus-visible:-outline-offset-2 lg:block lg:py-4 xl:px-5",
                i !== 0 && "md:border-l md:border-line",
                i % 2 && "border-l border-line",
                i >= 2 && "border-t border-line md:border-t-0",
              )}
            >
              <div className="flex w-full items-center justify-between gap-1 text-xs font-medium text-ink-2">
                <span className="hidden lg:inline">{c.title}</span>
                <span className="lg:hidden">{["Weekly sales", "Four-week sales", "Est. contribution", "Operating ratio"][i]}</span>
                <ArrowUpRight className="hidden size-3.5 text-muted group-hover:text-accent xl:block" />
              </div>
              <div className="mt-1 text-[21px] font-semibold tracking-[-.04em] sm:text-[22px] lg:mt-1.5 xl:text-[26px]">
                {c.value}
              </div>
              <div className="mt-1 flex flex-wrap gap-x-1 text-xs text-muted lg:gap-x-1.5 lg:text-[11px]">
                <span className={cn("font-medium", c.good ? "text-ink-2 lg:text-good" : i < 2 ? "text-ink-2 lg:text-warn" : "text-warn")}>{c.delta}</span>
                <span className="lg:hidden">{i ? "vs. prev 4w" : "vs. last wk"}</span>
                <span className="hidden lg:inline">{c.sub}</span>
              </div>
            </button>
          ))}
        </div>
      </Card>
      <div className="grid gap-3 lg:gap-4 lg:grid-cols-[minmax(0,1.8fr)_minmax(295px,1fr)]">
        <Trend view={view} metric={metric} setMetric={setMetric} />
        <Concentration view={view} select={setActive} />
      </div>
      <Customers view={view} select={setActive} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-xs leading-relaxed text-muted">
          Sales use delivered miles at contract rates. Contribution is linehaul sales less the operating ledger. Each
          customer carries a share of daily fleet cost based on loaded and empty miles. Empty-mile cost is included
          once.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <SystemChip id="mcleod" />
          <SystemChip id="onprem_sql" />
          <Button size="sm" className="max-lg:h-11 max-lg:rounded-xl" onClick={() => openTrace(traceId)}>
            <FileSearch size={13} />
            Show inputs
          </Button>
        </div>
      </div>
      {active && (
        <CustomerDetail
          account={active}
          onClose={() => setActive(undefined)}
          onSources={() => {
            setActive(undefined);
            openTrace(traceId);
          }}
        />
      )}
    </div>
  );
}

const perLoad = ({ revenue, loads }: { revenue: number; loads: number }) => loads ? usd(revenue / loads) : "—";

function SalesPace({ view, onSources }: { view: BusinessView; onSources: () => void }) {
  const [open, setOpen] = useState(false);
  const { current, annualFleetRevenue, annualFleetLoads } = view;
  return (
    <>
      <button
        type="button"
        data-testid="business-sales-pace"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="group relative grid w-full grid-cols-2 items-center py-3 text-left transition-colors hover:bg-panel-2 focus-visible:-outline-offset-2 md:grid-cols-4 lg:py-4"
      >
        <span className="px-3 xl:px-5">
          <span className="block text-xs font-medium text-ink-2 lg:text-[13px]">Annualized <span className="hidden lg:inline">linehaul </span>sales</span>
          <span data-testid="business-annualized-sales" title={usd(annualFleetRevenue, 2)}
            className="mt-1 block text-[28px] leading-tight font-semibold tracking-[-.04em] sm:text-[32px] xl:text-4xl">
            {formatPace(annualFleetRevenue)}
          </span>
          <span className="mt-1 block text-xs text-muted"><span className="lg:hidden">Linehaul · 4 wk</span><span className="hidden lg:inline">Last 4 weeks</span> × {fourWeekPeriods}</span>
        </span>
        <span className="border-l border-line pl-3 xl:pl-5">
          <span className={label}>Loads delivered</span>
          <span className="mt-1 block text-[21px] font-semibold tracking-tight sm:text-2xl">{num(current.loads)}</span>
          <span className="mt-1 block text-xs text-muted">{windowLabel}</span>
        </span>
        <span className="hidden border-l border-line pl-3 md:block xl:pl-5">
          <span className={label}>Sales per load</span>
          <span className="mt-1 block text-2xl font-semibold tracking-tight">{perLoad(current)}</span>
          <span className="mt-1 block text-xs text-muted">Four-week average</span>
        </span>
        <span className="hidden border-l border-line pl-3 md:block xl:pl-5">
          <span className={label}>Annualized volume</span>
          <span className="mt-1 block text-2xl font-semibold tracking-tight">{num(annualFleetLoads)}</span>
          <span className="mt-1 block text-xs text-muted">Loads at this pace</span>
        </span>
        <ChevronRight className="absolute right-3 size-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent xl:right-5" />
      </button>
      {open && (
        <Sheet open onOpenChange={setOpen} title="Annualized linehaul sales" testId="business-pace-detail"
          description={`Four weeks of delivered freight · ${windowLabel}`}>
          <div className="space-y-5 p-4 md:p-5">
            <div>
              <div className="text-3xl font-semibold tracking-tight">{usd(annualFleetRevenue)}</div>
              <p className="mt-1 text-[13px] leading-relaxed text-muted">
                The fleet delivered {num(current.loads)} loads in four weeks. At the same pace, it would deliver {num(annualFleetLoads)} loads over 52 weeks.
              </p>
            </div>
            <table className="w-full text-right text-[13px]">
              <thead className="text-xs text-muted">
                <tr className="[&>th]:pb-2 [&>th]:font-medium">
                  <th className="text-left">Week ending</th><th>Loads</th><th>Sales / load</th><th>Linehaul</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line border-y border-line">
                {view.weeks.slice(-4).map(w => (
                  <tr key={w.week} className="[&>td]:py-2.5">
                    <td className="text-left">{w.label}</td><td>{num(w.loads)}</td>
                    <td>{perLoad(w)}</td><td>{usd(w.revenue)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold [&>td]:pt-2.5">
                  <td className="text-left">4 weeks</td><td>{num(current.loads)}</td>
                  <td>{perLoad(current)}</td><td>{usd(current.revenue)}</td>
                </tr>
              </tfoot>
            </table>
            <div className="rounded-xl border border-line bg-panel-2 p-3 text-[13px] text-ink-2">
              <p className="font-medium text-ink">{usd(current.revenue, 2)} × {fourWeekPeriods} = {usd(annualFleetRevenue, 2)}</p>
              <p className="mt-1">This estimate holds contract rates, freight mix and volume constant through all 52 weeks.</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button className={link} onClick={() => { setOpen(false); onSources(); }}>
                <FileSearch size={13} /> Show inputs
              </button>
              <Link className={link} href="/directors/pricing">Model rate changes <ArrowRight size={13} /></Link>
            </div>
          </div>
        </Sheet>
      )}
    </>
  );
}

function Trend({
  view,
  metric,
  setMetric,
}: {
  view: BusinessView;
  metric: Metric;
  setMetric: (metric: Metric) => void;
}) {
  const ratio = metric === "operatingRatio";
  const sales = metric === "revenue";
  const { weeks, last } = view;
  const compact = useCompact();
  const stroke = compact ? "var(--ink-2)" : "var(--accent)";
  return (
    <Card className="min-w-0 px-4 pt-4 pb-1 lg:pb-4 xl:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Weekly results</h2>
        <span className="text-xs text-muted md:hidden">{weeks[0].label} – {last.label}</span>
        <div
          className="inline-flex rounded-lg border border-line bg-panel-2 p-0.5 max-md:w-full"
          role="group"
          aria-label="Financial measure"
        >
          {(Object.keys(series) as Metric[]).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === metric}
              onClick={() => setMetric(id)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium max-lg:min-h-10 max-lg:text-[13px] max-md:flex-1",
                metric === id ? "bg-panel text-ink shadow-sm" : "text-muted hover:text-ink",
              )}
            >
              {series[id].title}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted lg:gap-x-5">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ background: stroke }} />
          {compact && sales ? "Sales" : series[metric].name}{" "}
          <b className="font-semibold text-ink">{ratio ? pct(last[metric]) : usd(last[metric])}</b>
        </span>
        {sales && (
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-muted" />
            {compact ? "Cost" : "Operating cost"} <b className="font-semibold text-ink">{usd(last.cost)}</b>
          </span>
        )}
        {ratio && <span>Operating cost ÷ sales · Break-even at 100%</span>}
        <span className="ml-auto hidden md:inline">Week ending {last.label}</span>
      </div>
      <div className="mt-3 h-[150px] min-w-0 md:mt-4 md:h-[195px]">
        <ResponsiveContainer>
          <ComposedChart data={weeks} margin={{ left: -4, right: 10, top: 5, bottom: 0 }}>
            <defs>
              <linearGradient id="business-area" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={stroke} stopOpacity={0.17} />
                <stop offset="100%" stopColor={stroke} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--grid)" />
            <XAxis
              dataKey="label"
              tick={axis}
              minTickGap={15}
              interval="preserveStartEnd"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
            />
            <YAxis
              width={compact ? 54 : 68}
              domain={["auto", "auto"]}
              tick={axis}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => (ratio ? pct(Number(v), 0) : formatPace(Number(v)))}
            />
            <Tooltip
              contentStyle={{ background: "var(--panel)", borderColor: "var(--line)", borderRadius: 10, fontSize: 12 }}
              itemStyle={{ color: "var(--ink)" }}
              formatter={(v) => (ratio ? pct(Number(v)) : usd(Number(v)))}
              labelFormatter={(l) => `Week ending ${l}`}
            />
            {ratio && <ReferenceLine y={100} stroke="var(--muted)" strokeDasharray="4 4" ifOverflow="extendDomain" />}
            <Area
              key={metric}
              dataKey={metric}
              name={series[metric].name}
              type="monotone"
              fill="url(#business-area)"
              fillOpacity={1}
              stroke={stroke}
              strokeWidth={2.5}
              dot={{ r: 2.75, strokeWidth: 1.5, stroke: "var(--panel)", fill: stroke }}
              activeDot={{ r: 5 }}
              isAnimationActive={false}
            />
            {sales && (
              <Line
                dataKey="cost"
                type="monotone"
                name="Operating cost"
                stroke="var(--muted)"
                strokeWidth={1.75}
                dot={false}
                strokeDasharray="5 3"
                isAnimationActive={false}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-muted lg:mt-1">
        <span>{compact ? last.label : "12 weeks"} · {num(last.loads)} loads{!compact && " in the latest week"}</span>
        <Link className={link} href="/directors/finance">
          Cost breakdown <ArrowUpRight size={13} />
        </Link>
      </div>
    </Card>
  );
}

function Concentration({ view, select }: { view: BusinessView; select: (account: Account) => void }) {
  const compact = useCompact("(max-width: 1023px)");
  const [expanded, setExpanded] = useState(false);
  const colors = compact ? ["var(--ink-2)", "var(--muted)", "var(--line-strong)"] : ["var(--accent)", "var(--s3)", "var(--s4)"];
  const top = view.customers.slice(0, 3);
  return (
    <Card className="flex min-w-0 flex-col px-4 lg:py-4 xl:p-5">
      {compact ? (
        <button className="flex min-h-14 w-full items-center justify-between gap-2 text-left" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          <span className="text-[15px] font-semibold">Top three customers</span>
          <span className="flex items-center gap-1.5 text-[13px] text-muted">
            <b className="text-[15px] font-semibold text-ink">{pct(view.topShare)}</b> of sales
            <ChevronDown size={16} className={cn("transition-transform", expanded && "rotate-180")} />
          </span>
        </button>
      ) : (
        <>
          <h2 className="text-base font-semibold">Customer concentration</h2>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-xs text-muted">
            <strong className="text-[26px] font-semibold tracking-[-.04em] text-ink">{pct(view.topShare)}</strong>
            of sales from the top three
          </p>
        </>
      )}
      <div className={cn("flex flex-1 flex-col", compact && !expanded && "hidden")}>
      <div className="mb-3 flex h-2.5 lg:mt-3 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {top.map((a, i) => (
          <span key={a.id} style={{ width: `${a.share}%`, background: colors[i] }} />
        ))}
        <span className="bg-line" style={{ width: `${view.otherShare}%` }} />
      </div>
      <div className="flex-1 divide-y divide-line">
        {top.map((a, i) => (
          <button
            key={a.id}
            onClick={() => select(a)}
            className="group flex w-full items-center gap-2 py-2.5 text-left text-[15px] hover:text-accent max-lg:min-h-12 lg:text-xs"
          >
            <span className="size-2 shrink-0 rounded-full" style={{ background: colors[i] }} />
            <span className="flex-1 truncate font-medium">{a.name}</span>
            <span>{pct(a.share)}</span>
            <ChevronRight className="size-3.5 text-muted transition-transform group-hover:translate-x-0.5" />
          </button>
        ))}
        <div className="flex items-center justify-between gap-2 py-2.5 pr-5 text-xs text-muted">
          <span>Other customers</span>
          <span>{pct(view.otherShare)}</span>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted">
        {windowLabel}
        <Link className={link} href="/directors/pricing">
          Model rates <ArrowRight size={13} />
        </Link>
      </div>
      </div>
    </Card>
  );
}

function Customers({ view, select }: { view: BusinessView; select: (account: Account) => void }) {
  const compact = useCompact("(max-width: 1023px)");
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState("sales");
  const [tier, setTier] = useState("");
  const rows = view.customers
    .filter((c) => (!tier || c.tier === tier) && c.name.toLowerCase().includes(query.toLowerCase().trim()))
    .sort((a, b) =>
      order === "margin"
        ? a.margin - b.margin
        : order === "empty"
          ? b.emptyCost - a.emptyCost
          : order === "service"
            ? a.service - b.service
            : b.revenue - a.revenue,
    );
  const field = "h-11 min-w-0 rounded-xl border border-line-strong bg-panel px-2 text-[13px] text-ink-2 lg:h-8 lg:rounded-lg lg:text-xs";
  const clear = () => { setQuery(""); setTier(""); };
  return (
    <Card className="min-w-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 xl:px-5">
        <div>
          <h2 className="text-base font-semibold">Customer profitability</h2>
          <p className="mt-0.5 text-xs text-muted">
            {windowLabel} · {rows.length} {rows.length === 1 ? "customer" : "customers"}
            {!compact && " · Choose one for its weekly results and lanes."}
          </p>
        </div>
        <div className="grid w-full grid-cols-[2fr_3fr] gap-2 sm:flex sm:w-auto sm:flex-wrap">
          <label className="col-span-2 flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-line-strong px-2.5 focus-within:border-accent focus-within:ring-1 focus-within:ring-accent lg:gap-1.5 lg:rounded-lg">
            <Search className="size-4 shrink-0 text-muted lg:size-3.5" />
            <input
              className="h-[42px] min-w-0 flex-1 text-base focus-visible:outline-none sm:w-40 lg:h-8 lg:text-xs"
              type="search"
              placeholder="Find a customer"
              aria-label="Find a customer"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <select className={field} aria-label="Customer tier" value={tier} onChange={(e) => setTier(e.target.value)}>
            <option value="">All tiers</option>
            <option value="premium">Premium</option>
            <option value="standard">Standard</option>
          </select>
          <select
            className={field}
            aria-label="Sort customers"
            value={order}
            onChange={(e) => setOrder(e.target.value)}
          >
            <option value="sales">Highest sales</option>
            <option value="margin">Lowest margin</option>
            <option value="empty">Highest empty cost</option>
            <option value="service">Lowest on-time rate</option>
          </select>
        </div>
      </div>
      {compact ? (
        <ul className="divide-y divide-line border-t border-line">
          {rows.map(a => (
            <li key={a.id}>
              <button onClick={() => select(a)} className="flex w-full items-center gap-2 px-4 py-3 text-left active:bg-panel-2">
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2 text-[15px] font-medium">
                    <span>{a.name}</span>
                    <span className={cn("font-semibold", a.margin < 0 && "text-bad")}>{pct(a.margin)}<span className="sr-only"> margin</span></span>
                  </span>
                  <span className="mt-1 flex flex-wrap justify-between gap-x-1 text-xs text-muted">
                    <span>{usd(a.revenue)} sales</span>
                    <span>{order === "empty" ? usd(a.emptyCost) + " empty cost" : order === "service" ? pct(a.service) + " on time" : usd(a.contribution) + " contribution"}</span>
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted" />
              </button>
            </li>
          ))}
          {!rows.length && (
            <li className="py-4 text-center text-muted">
              No customers found. <button className={link} onClick={clear}>Clear filters</button>
            </li>
          )}
        </ul>
      ) : <div className="max-h-[446px] overflow-auto">
        <table className="w-full text-right text-[13px] whitespace-nowrap">
          <thead className="sticky top-0 z-10 bg-panel-2 text-xs text-muted">
            <tr className="[&>th]:border-y [&>th]:border-line [&>th]:px-3 [&>th]:py-2.5 [&>th]:font-medium">
              <th className="pl-5! text-left">Customer</th>
              <th>Loads</th>
              <th>On time</th>
              <th>Sales</th>
              <th>Empty cost</th>
              <th>Est. contribution</th>
              <th>Margin</th>
              <th aria-label="Customer details" />
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr
                key={a.id}
                className="group cursor-pointer border-b border-line transition-colors last:border-0 hover:bg-panel-2 [&>td]:px-3 [&>td]:py-2.5"
                onClick={() => select(a)}
              >
                <td className="pl-5! text-left">
                  <button className="font-medium group-hover:text-accent">{a.name}</button>
                  <span className="ml-2 hidden text-[11px] text-muted capitalize xl:inline">{a.tier}</span>
                </td>
                <td>{num(a.loads)}</td>
                <td>{pct(a.service)}</td>
                <td className="font-medium">{usd(a.revenue)}</td>
                <td>{usd(a.emptyCost)}</td>
                <td>{usd(a.contribution)}</td>
                <td className={cn("font-semibold", a.margin < 0 ? "text-bad" : "text-ink")}>{pct(a.margin)}</td>
                <td className="pr-5!">
                  <ChevronRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5" />
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={8} className="p-8 text-center text-muted">
                  No customers found.{" "}
                  <button
                    className={link}
                    onClick={clear}
                  >
                    Clear filters
                  </button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>}
      <div className="flex flex-wrap items-center justify-between gap-1 border-t border-line bg-panel-2 px-4 py-3 text-xs text-muted lg:gap-2 lg:px-5">
        <span>
          Fleet empty-mile cost <b className="font-semibold text-ink">{usd(view.current.emptyCost)}</b> · Four weeks
        </span>
        {view.largestEmpty && (
          <button className={link} onClick={() => select(view.largestEmpty)}>
            Largest share · {view.largestEmpty.name} <ArrowUpRight size={13} />
          </button>
        )}
      </div>
    </Card>
  );
}

function CustomerDetail({
  account: a,
  onClose,
  onSources,
}: {
  account: Account;
  onClose: () => void;
  onSources: () => void;
}) {
  const compact = useCompact("(max-width: 1023px)");
  const peak = Math.max(1, ...a.weekly.map((w) => w.revenue));
  return (
    <Sheet
      open
      onOpenChange={(open) => !open && onClose()}
      width="max-w-2xl"
      title={a.name}
      testId="customer-detail"
      description={`${a.tier === "premium" ? "Premium" : "Standard"} · ${windowLabel} · ${pct(a.share)} of sales`}
    >
      <div className="space-y-5 p-4 md:p-5">
        <div className="grid grid-cols-4 gap-2 md:gap-3">
          {[
            ["Loads", num(a.loads)],
            ["On time", pct(a.service)],
            ["Empty miles", num(a.emptyMiles)],
            ["Margin", pct(a.margin)],
          ].map(([title, value]) => (
            <div key={title}>
              <p className={label}>{title}</p>
              <p className="mt-1 text-[17px] font-semibold tracking-tight md:text-xl">{value}</p>
            </div>
          ))}
        </div>
        <dl className="divide-y divide-line rounded-xl border border-line bg-panel-2 px-3 text-sm md:rounded-lg md:px-4 md:text-[13px]">
          <div className="flex justify-between py-2.5">
            <dt>Linehaul sales</dt>
            <dd>{usd(a.revenue)}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-x-3 py-2.5">
            <dt>Allocated operating cost</dt>
            <dd>−{usd(a.cost)}</dd>
            <p className="mt-1 w-full text-xs text-muted">
              Includes {usd(a.emptyCost)} on empty miles · {pct(a.deadhead)} deadhead
            </p>
          </div>
          <div className="flex justify-between py-2.5 font-semibold">
            <dt>Estimated contribution</dt>
            <dd>{usd(a.contribution)}</dd>
          </div>
        </dl>
        <section>
          <h3 className="mb-3 text-sm font-semibold">Weekly sales and service</h3>
          <div className="grid grid-cols-[3rem_1fr_auto_auto] items-center gap-x-2 gap-y-2 text-right text-[13px] md:gap-x-3 md:text-xs">
            <span className="text-left text-muted">Ending</span>
            <span className="text-muted">Sales</span>
            <span className="text-muted">Loads</span>
            <span className="text-muted">On time</span>
            {a.weekly.map((w) => (
              <div className="contents" key={w.label}>
                <span className="text-left">{w.label}</span>
                <div className="flex items-center justify-end gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line md:h-2">
                    <div className="h-full rounded-full bg-muted lg:bg-accent" style={{ width: `${(100 * w.revenue) / peak}%` }} />
                  </div>
                  <span className="w-[74px] font-medium">{usd(w.revenue)}</span>
                </div>
                <span>{num(w.loads)}</span>
                <span>{w.loads ? pct(w.service) : "—"}</span>
              </div>
            ))}
          </div>
        </section>
        <section>
          <h3 className="mb-3 text-sm font-semibold">Contract lanes · {a.lanes.length}</h3>
          {compact ? (
            <div className="divide-y divide-line border-y border-line">
              {a.lanes.map(l => (
                <details key={l.lane} className="group">
                  <summary className="flex min-h-14 list-none items-center gap-2 py-3 [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2 text-[15px] font-medium">
                        <span>{l.lane.replace(" to ", " → ")}</span>
                        <span className={cn("font-semibold", l.margin < 0 && "text-bad")}>{pct(l.margin)}<span className="sr-only"> margin</span></span>
                      </span>
                      <span className="mt-1 flex flex-wrap justify-between gap-x-1 text-xs text-muted">
                        <span>{usd(l.revenue)} sales</span>
                        <span>{num(l.loads)} loads · {pct(l.service)} on time</span>
                      </span>
                    </span>
                    <ChevronDown className="size-4 shrink-0 -rotate-90 text-muted transition-transform group-open:rotate-0" />
                  </summary>
                  <dl className="mb-3 space-y-1.5 rounded-xl border border-line bg-panel-2 p-3 text-[13px]">
                    {[
                      ["Loaded miles", num(l.loadedMiles)], ["Empty miles", num(l.emptyMiles)],
                      ["Allocated cost", usd(l.cost)], ["Includes empty-mile cost", usd(l.emptyCost)],
                      ["Est. contribution", usd(l.contribution)],
                    ].map(([title, value]) => (
                      <div className="flex justify-between gap-2" key={title}><dt className="text-muted">{title}</dt><dd className="font-medium">{value}</dd></div>
                    ))}
                  </dl>
                </details>
              ))}
            </div>
          ) : <div className="overflow-auto rounded-lg border border-line">
            <table className="w-full text-right text-xs whitespace-nowrap">
              <thead className="bg-panel-2 text-muted">
                <tr className="[&>th]:px-2.5 [&>th]:py-2 [&>th]:font-medium">
                  <th className="text-left">Lane</th>
                  <th>Loads</th>
                  <th>On time</th>
                  <th>Sales</th>
                  <th>Empty cost</th>
                  <th>Margin</th>
                </tr>
              </thead>
              <tbody>
                {a.lanes.map((l) => (
                  <tr key={l.lane} className="border-t border-line [&>td]:px-2.5 [&>td]:py-2">
                    <td className="text-left font-medium">{l.lane}</td>
                    <td>{num(l.loads)}</td>
                    <td>{pct(l.service)}</td>
                    <td>{usd(l.revenue)}</td>
                    <td>{usd(l.emptyCost)}</td>
                    <td>{pct(l.margin)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}
        </section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button className={link} onClick={onSources}>
            <FileSearch size={13} />
            Show inputs
          </button>
          <Link className={link} href="/directors/pricing">
            Compare contract rates <ArrowUpRight size={13} />
          </Link>
        </div>
      </div>
    </Sheet>
  );
}
