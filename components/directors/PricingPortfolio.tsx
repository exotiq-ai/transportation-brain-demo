"use client";

import { ChevronDown, FileSearch, Search } from "lucide-react";
import { Fragment, useState } from "react";
import { useCompact } from "@/components/shared/useCompact";
import { Sheet, Skeleton } from "@/components/ui";
import { laneEvidence } from "@/lib/agents/plans/pricing";
import { num, pct, usd, usd2 } from "@/lib/format";
import { portfolioSummary, type PricingBook, type PricingLane } from "@/lib/kpi/pricing";
import { useSession } from "@/lib/store/session";
import { useData } from "@/lib/useData";
import { cn } from "@/lib/utils";

function CustomerBreakdown({ lane, onClose }: { lane: PricingLane; onClose: () => void }) {
  const { data } = useData(`pricing-lane-${lane.laneId}`, (role) => laneEvidence(role, lane.laneId));
  const openTrace = useSession((s) => s.openTrace);
  if (!data) return <Skeleton className="h-20" />;
  return (
    <div className="space-y-2">
      <p className="text-muted">{num(data.miles)} practical miles · {num(lane.loads4wk)} loads · {pct(lane.onTime4wk)} on time · {pct(lane.emptyPct4wk)} empty miles</p>
      {data.customers.map((c) => (
        <div key={c.name} className="grid grid-cols-2 gap-x-2 gap-y-1 lg:grid-cols-[1fr_auto_auto] lg:gap-4">
          <span className="font-medium max-lg:col-span-2 max-lg:text-sm">{c.name}</span>
          <span>{c.count} loads</span><span className="max-lg:text-right">{pct(c.onTime)} on time</span>
        </div>
      ))}
      <button onClick={() => { onClose(); openTrace(data.traceId); }} className="inline-flex items-center gap-1 font-medium text-accent hover:underline max-lg:min-h-11">
        <FileSearch className="size-3" />Show load and route inputs
      </button>
    </div>
  );
}

export function PricingPortfolio({ book, onClose }: { book: PricingBook; onClose: () => void }) {
  const compact = useCompact("(max-width: 1023px)");
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState("margin");
  const [expanded, setExpanded] = useState<string>();
  const rows = book.portfolio.filter((l) => l.lane.toLowerCase().includes(query.toLowerCase().trim()))
    .sort((a, b) => order === "index" ? a.rateIndex - b.rateIndex : order === "revenue" ? b.annualRevenue - a.annualRevenue : a.margin - b.margin);
  const totals = portfolioSummary(rows);
  return (
    <Sheet open onOpenChange={(v) => !v && onClose()} title="Margin by lane" description={`Current rates · Annualized from four weeks at ${usd2(book.cpm)} per total mile, including empty runs.`}
      width="max-w-3xl" testId="pricing-portfolio">
      <div className="space-y-3 p-4 lg:space-y-4 lg:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-line-strong px-3 text-base focus-within:border-accent focus-within:ring-1 focus-within:ring-accent lg:h-9 lg:rounded-md lg:text-[13px]">
            <Search className="size-4 shrink-0 text-muted" /><input type="search" className="min-w-0 flex-1 focus-visible:outline-none" placeholder={compact ? "Find city" : "Origin or destination"} aria-label="Origin or destination" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <select aria-label="Sort lanes" className="h-11 rounded-xl border border-line-strong bg-panel px-2 text-[13px] lg:h-9 lg:rounded-md" value={order} onChange={(e) => setOrder(e.target.value)}>
            <option value="margin">Lowest margin</option><option value="index">Lowest rate index</option><option value="revenue">Highest revenue</option>
          </select>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl border border-line px-3 py-3 sm:grid-cols-4 lg:gap-4 lg:rounded-lg lg:px-4">
          {[
            ["Lanes", num(rows.length)], ["Annual revenue", usd(totals.revenue)],
            ["Est. operating profit", usd(totals.profit)], ["Est. margin", rows.length ? pct(totals.margin) : "—"],
          ].map(([label, value]) => <div key={label}><dt className="text-xs text-muted">{label}</dt><dd className="mt-1 text-base font-semibold">{value}</dd></div>)}
        </dl>
        {!!totals.losses && <p className="text-xs text-bad">{totals.losses} below cost · {usd(totals.shortfall)} estimated annual loss on those lanes</p>}
        {compact ? (
          <ul className="divide-y divide-line border-y border-line">
            {rows.map(l => {
              const active = expanded === l.laneId;
              return (
                <li key={l.laneId}>
                  <button onClick={() => setExpanded(active ? undefined : l.laneId)} aria-expanded={active}
                    className="flex w-full items-center gap-2 py-3 text-left active:bg-panel-2">
                    <span className="flex-1">
                      <span className="flex items-baseline justify-between gap-2 text-[15px] font-medium">
                        <span>{l.originHub} → {l.destination}</span>
                        <span className={cn("font-semibold", l.margin < 0 && "text-bad")}>{pct(l.margin)}</span>
                      </span>
                      <span className="mt-1 flex flex-wrap justify-between gap-x-1 text-xs text-muted">
                        <span>{usd2(l.revenuePerMile)}/mi · Index {l.rateIndex.toFixed(1)}</span>
                        <span>{order === "revenue" ? usd(l.annualRevenue) + " sales" : usd(l.annualProfit) + " profit"}</span>
                      </span>
                    </span>
                    <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform", !active && "-rotate-90")} />
                  </button>
                  {active && (
                    <div className="mb-3 space-y-3 rounded-xl border border-line bg-panel-2 p-3 text-[13px]">
                      <dl className="space-y-1.5 border-b border-line pb-3">
                        {[
                          ["Annual sales", usd(l.annualRevenue)], ["Annual cost", usd(l.annualCost)],
                          ["Est. annual profit", usd(l.annualProfit)], ["Break-even / loaded mi", usd2(l.breakEvenRate)],
                        ].map(([title, value]) => (
                          <div className="flex justify-between" key={title}><dt className="text-muted">{title}</dt><dd className="font-medium">{value}</dd></div>
                        ))}
                      </dl>
                      <CustomerBreakdown lane={l} onClose={onClose} />
                    </div>
                  )}
                </li>
              );
            })}
            {!rows.length && <li className="py-6 text-center text-muted">No lanes found. Try a different city.</li>}
          </ul>
        ) : <>
        <p className="text-xs text-muted">Break-even is the rate per loaded mile needed to cover every mile. Expand any lane to review its customers.</p>
        <div className="overflow-auto rounded-lg border border-line">
          <table className="w-full text-right text-xs whitespace-nowrap">
            <thead className="bg-panel-2 text-muted">
              <tr className="[&>th]:px-2 [&>th]:py-2.5 [&>th]:font-medium">
                <th className="text-left">Lane</th><th>Index</th><th>Rate</th><th>Break-even</th><th>Annual profit</th><th>Margin</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((l) => {
                const active = expanded === l.laneId;
                return (
                  <Fragment key={l.laneId}>
                    <tr className={cn("cursor-pointer border-t border-line hover:bg-panel-2 [&>td]:px-2 [&>td]:py-2.5", active && "bg-accent-soft")} onClick={() => setExpanded(active ? undefined : l.laneId)}>
                      <td className="text-left font-medium"><button aria-expanded={active} className="inline-flex items-center gap-1">
                        <ChevronDown className={cn("size-3.5 text-muted transition-transform", !active && "-rotate-90")} />{l.originHub} → {l.destination}
                      </button></td>
                      <td>{l.rateIndex.toFixed(1)}</td><td>{usd2(l.revenuePerMile)}</td><td>{usd2(l.breakEvenRate)}</td>
                      <td>{usd(l.annualProfit)}</td><td className={cn("font-semibold", l.margin < 0 && "text-bad")}>{pct(l.margin)}</td>
                    </tr>
                    {active && <tr className="border-t border-line bg-panel-2"><td colSpan={6} className="p-4 text-left"><CustomerBreakdown lane={l} onClose={onClose} /></td></tr>}
                  </Fragment>
                );
              })}
              {!rows.length && <tr><td colSpan={6} className="p-8 text-center text-muted">No lanes found. Try a different city.</td></tr>}
            </tbody>
          </table>
        </div>
        </>}
      </div>
    </Sheet>
  );
}
