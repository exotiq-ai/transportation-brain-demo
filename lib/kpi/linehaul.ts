/** Keep the CEO views on the same 52-week basis. Round the four-week
 * sales total to cents once, after summing the underlying contracts. */
export const fourWeekPeriods = 52 / 4;

export function annualizedLinehaul(sales: number) {
  return (Math.round(sales * 100) * fourWeekPeriods) / 100;
}

const compactUSD = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 2,
});
export const formatPace = (amount: number) => compactUSD.format(amount);

export type QuoteBasis = Record<string, { miles: number; revenue: number }>;
export function quoteBasis(rows: { laneId: string; loadedMiles: number; contractRatePerMile: number }[]) {
  const basis: QuoteBasis = {};
  for (const row of rows) {
    const item = (basis[row.laneId] ??= { miles: 0, revenue: 0 });
    item.miles += row.loadedMiles;
    item.revenue += row.loadedMiles * row.contractRatePerMile;
  }
  return basis;
}
export function quoteImpact(basis: QuoteBasis, changes: { laneId: string; proposedRate: number }[], retainedPct = 100) {
  if (!Number.isFinite(retainedPct) || retainedPct < 0 || retainedPct > 100) return;
  let prior = 0,
    full = 0;
  const seen = new Set<string>();
  for (const quote of changes) {
    const row = basis[quote.laneId];
    if (!row || !Number.isFinite(quote.proposedRate) || quote.proposedRate <= 0 || seen.has(quote.laneId)) return;
    seen.add(quote.laneId);
    prior += row.revenue;
    full += row.miles * quote.proposedRate;
  }
  if (!full || !prior) return;
  return {
    delta: (annualizedLinehaul(full) * retainedPct) / 100 - annualizedLinehaul(prior),
    retention: (100 * prior) / full,
  };
}
