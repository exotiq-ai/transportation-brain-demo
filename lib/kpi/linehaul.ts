/** Keep the CEO views on the same 52-week basis. Round the four-week
 * sales total to cents once, after summing the underlying contracts. */
export const fourWeekPeriods = 52 / 4;

export function annualizedLinehaul(sales: number) {
  return Math.round(sales * 100) * fourWeekPeriods / 100;
}

const compactUSD = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2,
});
export const formatPace = (amount: number) => compactUSD.format(amount);
