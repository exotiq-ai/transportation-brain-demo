import { runPlan, type PlanCtx } from "@/lib/agents/run";
import { config } from "@/lib/config";
import { pct, usd, usd2 } from "@/lib/format";
import { customerMix, priceScenario, pricingBook, type PricingBook, type PricingTerms } from "@/lib/kpi/pricing";
import { canSeeDirector } from "@/lib/permissions";
import { useApprovalsStore } from "@/lib/store/approvals";
import { dayToDateStr, monthToDate } from "@/lib/time";
import type { CostRow, LaneSummaryRow, LoadRow, MarketRateRow } from "@/lib/tools/catalog";
import type { Role } from "@/lib/tools/types";
import type { Approval } from "@/lib/types";

const dateRange = { from: dayToDateStr(-28), to: dayToDateStr(-1) };
const actor = "rate_index_monitor";
const write = "mcleod.proposeRateChange";

function requirePricing(role: Role) {
  if (!canSeeDirector(role, "pricing")) throw new Error("Pricing proposals are only available to the CEO.");
}

async function readBook(ctx: PlanCtx) {
  const { mtd } = monthToDate();
  const [summary, market, cost] = await Promise.all([
    ctx.call<{ rows: LaneSummaryRow[] }>("mcleod.getLaneSummary", { ...dateRange, bucket: "week" }),
    ctx.call<{ rates: MarketRateRow[] }>("dat.getMarketRates", { weeks: 12 }),
    ctx.call<{ rows: CostRow[] }>("onprem_sql.getCostLedger", { from: dayToDateStr(mtd.fromDay), to: dayToDateStr(mtd.toDay) }),
  ]);
  if (!summary.data || !market.data || !cost.data?.rows.length) throw new Error("Missing lane, market or cost inputs.");
  return pricingBook(summary.data.rows, market.data.rates, cost.data.rows);
}

export async function loadPricing(role: Role) {
  requirePricing(role);
  let book: PricingBook | undefined;
  const { trace } = await runPlan({
    role, actor, trigger: "Which lanes qualify under the sample DAT scenario?",
    plan: async (ctx) => {
      book = await readBook(ctx);
      const k = config.kpis.premiumLane;
      return {
        reasoning: `I multiplied four weeks of fleet linehaul sales by 13 to estimate a 52-week baseline. I kept lanes above ${k.minOnTime}% on time and below ${k.maxRateIndex}% of the sample DAT rate. I multiplied the gap per loaded mile by 52 weeks of average volume. Margin estimates use ${usd2(book.cpm)} per mile from the sample month-to-date ledger, including empty miles.`,
        answer: `**DAT sample only.** The December map places DAT outside production. Fleet linehaul runs at **${usd(book.annualFleetRevenue)} annualized**. Matching the sample rates on ${book.lanes.length} lanes would add **${usd(book.marketGap)}** in annual revenue at unchanged volume, before rounding quotes to cents.`,
      };
    },
  });
  if (!book) throw new Error("The pricing review did not return a result.");
  return { book, traceId: trace.id };
}

// Keep each lane in one simulation until its reviewer rejects it or requests changes.
export function coveredLanes(approvals: Approval[]) {
  const covered = new Map<string, Approval>();
  for (const approval of approvals) {
    if (approval.toolId !== write || (approval.status !== "pending" && approval.status !== "approved")) continue;
    const args = approval.args as { changes?: { laneId: string }[] };
    for (const change of args.changes ?? []) covered.set(change.laneId, approval);
  }
  return covered;
}

export async function queuePrices(role: Role, selected: string[], terms: PricingTerms) {
  requirePricing(role);
  if (![95, 100, 105].includes(terms.marketPct) || !Number.isInteger(terms.retainedPct) || terms.retainedPct < 80 || terms.retainedPct > 100) {
    throw new Error("Choose a rate scenario and retain 80–100% of volume.");
  }
  const { trace } = await runPlan({
    role, actor, trigger: "Model premium lane rates against sample DAT quotes", instant: true,
    plan: async (ctx) => {
      const book = await readBook(ctx);
      const blocked = coveredLanes(useApprovalsStore.getState().approvals);
      const scenario = priceScenario(book, selected, terms);
      const { included } = scenario;
      if (!included.length || included.length !== selected.length || included.some((l) => blocked.has(l.laneId))) {
        throw new Error("These lanes are no longer available. Check the approval queue.");
      }
      const rationale = `At ${terms.marketPct}% of sample DAT rates rounded to cents and ${terms.retainedPct}% of current volume, annual linehaul would move from ${usd(scenario.baseline)} to ${usd(scenario.projected)}. With costs fixed at ${usd(scenario.cost)}, estimated margin moves from ${pct(scenario.oldMargin)} to ${pct(scenario.newMargin)}.`;
      const request = await ctx.call(write, {
        changes: included.map((l) => ({ laneId: l.laneId, lane: l.lane, currentRate: l.revenuePerMile, proposedRate: l.proposedRate })),
      }, {
        approval: { directorSlug: "pricing", retainedPct: terms.retainedPct, risk: terms.marketPct > 100 || scenario.delta < 0 ? "high" : "medium", rationale },
      });
      if (!request.approvalId) throw new Error(request.message ?? "Unable to queue rate changes.");
      return {
        reasoning: `${rationale} The model repeats four weeks of loaded miles 13 times. It excludes lanes with pending or approved simulations.`,
        answer: `**${request.approvalId}** models an annual revenue change of **${usd(scenario.delta)}** on ${included.length} ${included.length === 1 ? "lane" : "lanes"}. This scenario uses sample DAT rates. No rates changed and no customers were contacted.`,
        table: {
          columns: ["Lane", "Current", "Modeled", "Annual change"], align: ["left", "right", "right", "right"],
          rows: included.map((l) => [l.lane, usd2(l.revenuePerMile), usd2(l.proposedRate), usd(l.delta)]),
        },
      };
    },
  });
  const id = trace.calls.find((c) => c.toolId === write)?.approvalId;
  if (!id) throw new Error("Missing approval reference.");
  return { traceId: trace.id, id };
}

export async function laneEvidence(role: Role, laneId: string) {
  requirePricing(role);
  let customers: ReturnType<typeof customerMix> = [];
  let miles = 0;
  const { trace } = await runPlan({
    role, actor: "lane_profitability", trigger: "Check the customer mix and route mileage",
    plan: async (ctx) => {
      const [loads, route] = await Promise.all([
        ctx.call<{ loads: LoadRow[] }>("mcleod.getLoads", { ...dateRange, laneIds: [laneId] }),
        ctx.call<{ practicalMiles: number }>("pcmiler.getRouteMiles", { laneId }),
      ]);
      if (!loads.data || !route.data) throw new Error("Missing load or route data.");
      customers = customerMix(loads.data.loads);
      miles = route.data.practicalMiles;
      return {
        reasoning: "I grouped four weeks of delivered loads by customer and checked the practical route mileage through McLeod.",
        answer: `${loads.data.loads.length} loads for ${customers.length} customer${customers.length === 1 ? "" : "s"} on a ${miles}-mile lane.`,
      };
    },
  });
  return { miles, customers, traceId: trace.id };
}
