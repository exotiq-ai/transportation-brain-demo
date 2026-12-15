export const pct = (v: number, digits = 1) => `${v.toFixed(digits)}%`;
export const usd = (v: number, digits = 0) =>
  v.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: digits });
export const usd2 = (v: number) => usd(v, 2);
export const num = (v: number, digits = 0) =>
  v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const cents = (v: number) => `${v >= 0 ? "+" : "-"}${Math.abs(v * 100).toFixed(1)}¢`;
/** Rounds money for prose: $8,712 -> "$8,700", $1,283,400 -> "$1.28 million". */
export function usdRound(v: number): string {
  const a = Math.abs(v);
  if (a >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)} million`;
  if (a >= 10_000) return usd(Math.round(v / 1000) * 1000);
  if (a >= 1000) return usd(Math.round(v / 100) * 100);
  return usd(Math.round(v));
}
export const signed = (v: number, digits = 1, suffix = "") => `${v > 0 ? "+" : v < 0 ? "-" : ""}${Math.abs(v).toFixed(digits)}${suffix}`;
export function list(items: string[]): string {
  if (items.length <= 1) return items.join("");
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}
