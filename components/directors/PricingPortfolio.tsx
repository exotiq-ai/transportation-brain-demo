"use client";

import { ChevronDown, FileSearch, Search } from "lucide-react";
import { Fragment, useState } from "react";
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
        <div key={c.name} className="grid grid-cols-[1fr_auto_auto] gap-4">
          <span className="font-medium">{c.name}</span>
          <span>{c.count} loads</span><span>{pct(c.onTime)} on time</span>
        </div>
      ))}
      <button onClick={() => { onClose(); openTrace(data.traceId); }} className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
        <FileSearch className="size-3" />Show load and route inputs
      </button>
    </div>
  );
}

export function PricingPortfolio({ book, onClose }: { book: PricingBook; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState("margin");
  const [expanded, setExpanded] = useState<string>();
  const rows = book.portfolio.filter((l) => l.lane.toLowerCase().includes(query.toLowerCase().trim()))
    .sort((a, b) => order === "index" ? a.rateIndex - b.rateIndex : order === "revenue" ? b.annualRevenue - a.annualRevenue : a.margin - b.margin);
  const totals = portfolioSummary(rows);
  return (
    <Sheet open onOpenChange={(v) => !v && onClose()} title="Margin by lane" description={`Current rates · Annualized from four weeks at ${usd2(book.cpm)} per total mile, including empty runs.`}
      width="max-w-3xl" testId="pricing-portfolio">
      <div className="space-y-4 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex h-9 flex-1 items-center gap-2 rounded-md border border-line-strong px-3 text-[13px]">
            <Search className="size-4 text-muted" /><input type="search" className="min-w-0 flex-1" placeholder="Origin or destination" aria-label="Origin or destination" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <select aria-label="Sort lanes" className="h-9 rounded-md border border-line-strong bg-panel px-2 text-[13px]" value={order} onChange={(e) => setOrder(e.target.value)}>
            <option value="margin">Lowest margin</option><option value="index">Lowest rate index</option><option value="revenue">Highest revenue</option>
          </select>
        </div>
        <dl className="grid grid-cols-2 gap-4 rounded-lg border border-line px-4 py-3 sm:grid-cols-4">
          {[
            ["Lanes", num(rows.length)], ["Annual revenue", usd(totals.revenue)],
            ["Est. operating profit", usd(totals.profit)], ["Est. margin", rows.length ? pct(totals.margin) : "—"],
          ].map(([label, value]) => <div key={label}><dt className="text-xs text-muted">{label}</dt><dd className="mt-1 text-base font-semibold">{value}</dd></div>)}
        </dl>
        {!!totals.losses && <p className="text-xs text-bad">{totals.losses} below cost · {usd(totals.shortfall)} estimated annual loss on those lanes</p>}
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
      </div>
    </Sheet>
  );
}
