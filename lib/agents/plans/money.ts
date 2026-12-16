import { quoteBasis, quoteImpact } from "@/lib/kpi/linehaul";
import { config } from "@/lib/config";
import { num, pct, usd, usdRound } from "@/lib/format";
import { emptyMileCost, sum } from "@/lib/kpi";
import { COST_CATEGORIES, COST_LABELS, costBreakdown, hubBreakdown, laneViews } from "@/lib/kpi/derive";
import { roleLabel } from "@/lib/permissions";
import { useApprovalsStore } from "@/lib/store/approvals";
import type { CostRow, DieselRow, FuelResult, LaneSummaryRow, LoadRow, MarketRateRow, VehiclePosition } from "@/lib/tools/catalog";
import { dateStrToDay, dayToDateStr, formatTime, formatWeekday, monthToDate } from "@/lib/time";
import type { Plan } from "@/lib/agents/run";

const pending = (pred: (toolId?: string, title?: string) => boolean) =>
  useApprovalsStore.getState().approvals.find((a) => a.status === "pending" && pred(a.toolId, a.title));

/** Intent 3. "Which lanes are underpriced?" */
export const underpricedPlan: Plan = async (ctx) => {
  const s = await ctx.call<{ rows: LaneSummaryRow[] }>("mcleod.getLaneSummary", { from: dayToDateStr(-28), to: dayToDateStr(-1), bucket: "week" });
  const m = await ctx.call<{ rates: MarketRateRow[] }>("dat.getMarketRates", { weeks: 4 });
  const rows = s.data?.rows ?? [];
  const views = laneViews(rows.filter((r) => r.week === 0), rows, m.data?.rates ?? []);
  const under = views.filter((v) => v.underpriced).sort((a, b) => b.annualValue - a.annualValue);
  const total = sum(under, (u) => u.annualValue);
  const k = config.kpis.premiumLane;

  let proposed = 0;
  let proposedDelta: number | undefined;
  if (ctx.role === "ceo" && ctx.propose && under.length) {
    const top = under.slice(0, 2);
    const changes = top.map((u) => ({ laneId: u.laneId, lane: u.lane, currentRate: u.revenuePerMile, proposedRate: Math.round(u.marketRate * 100) / 100 }));
    const estimate = quoteImpact(quoteBasis(rows), changes);
    const effect = estimate ? ` At unchanged volume, matching the sample to the nearest cent would add ${usd(estimate.delta)} in annual linehaul revenue.` : "";
    const request = await ctx.call("mcleod.proposeRateChange", { changes }, {
      approval: { directorSlug: "pricing", risk: "medium", retainedPct: 100, rationale: `These ${top.length} lanes run above ${k.minOnTime}% on time and below ${k.maxRateIndex}% of the sample DAT rate.` + effect },
    });
    if (request.approvalId) {
      proposed = changes.length;
      proposedDelta = estimate?.delta;
    }
  }
  const approval = ctx.role === "ceo" ? pending((t) => t === "mcleod.proposeRateChange") : undefined;
  const queued = (approval?.args as { changes?: { laneId: string; proposedRate: number }[] } | undefined)?.changes;
  const estimate = queued && quoteImpact(quoteBasis(rows), queued, approval?.retainedPct);
  const sample = "**DAT sample only.** The December map places DAT outside production.\n";
  const answer = under.length
    ? `**${under.length} lanes** run above ${k.minOnTime}% on time and below ${k.maxRateIndex}% of the sample benchmark.\n` +
      `At unchanged volume, matching the sample on all ${under.length} lanes would add **${usdRound(total)} a year** in linehaul revenue before rounding quotes to cents.\n` +
      (approval && queued && estimate
        ? `Scenario **${approval.id}** covers ${queued.length} of these ${under.length} lanes. At ${approval.retainedPct ?? 100}% of volume, the modeled annual change is ${usd(estimate.delta)}. No contract rates change.`
        : "")
    : `No lane is both above ${k.minOnTime}% on time and below ${k.maxRateIndex}% of the sample rate.`;
  return {
    answer: sample + answer,
    reasoning: `I compared four weeks of on-time deliveries and lane contracts with sample DAT rates. No DAT API is connected. The model selects lanes above ${k.minOnTime}% on time and below ${k.maxRateIndex}% of the sample rate. Annual value equals the gap per loaded mile times average weekly loaded miles times 52.`,
    table: under.length ? {
      columns: ["Lane", "On-time (4 wk)", "Contract", "Sample DAT", "Rate index", "Modeled / yr"],
      align: ["left", "right", "right", "right", "right", "right"],
      rows: under.map((u) => [u.lane, pct(u.onTime4wk), `$${u.revenuePerMile.toFixed(2)}`, `$${u.marketRate.toFixed(2)}`, u.rateIndex.toFixed(1), usd(Math.round(u.annualValue / 1000) * 1000)]),
    } : undefined,
    links: ctx.role === "ceo" ? [{ label: "Model a rate change", href: "/directors/pricing" },
      ...(approval && estimate ? [{ label: `Review ${approval.id}`, href: `/approvals?review=${approval.id}` }] : []),
    ] : [{ label: "Open lane table", href: "/directors/operations#lanes" }],
    facts: { count: under.length, total, proposed, proposedDelta, lanes: under.map((u) => u.lane) },
  };
};

/** Intent 5. "What is driving cost per mile?" */
export const costPlan: Plan = async (ctx) => {
  const { mtd, lastMonth } = monthToDate();
  const curRows = await ctx.call<{ rows: CostRow[] }>("onprem_sql.getCostLedger", { from: dayToDateStr(mtd.fromDay), to: dayToDateStr(mtd.toDay) });
  const prevRows = await ctx.call<{ rows: CostRow[] }>("onprem_sql.getCostLedger", { from: dayToDateStr(lastMonth.fromDay), to: dayToDateStr(lastMonth.toDay) });
  const cur = costBreakdown(curRows.data?.rows ?? []);
  const prev = costBreakdown(prevRows.data?.rows ?? []);
  const lanes = await ctx.call<{ rows: LaneSummaryRow[] }>("mcleod.getLaneSummary", { from: dayToDateStr(-7), to: dayToDateStr(-1), bucket: "week" });
  const fuel = await ctx.call<FuelResult>("wex.getFuelTransactions", { from: dayToDateStr(-7), to: dayToDateStr(-1) });
  const eia = await ctx.call<{ weeks: DieselRow[] }>("eia.getDieselPrice", { weeks: 8 });
  const wo = await ctx.call<{ outOfServiceUnits: number; estCost: number; openCount: number }>("tmt.getWorkOrders", {});

  const weeks = eia.data?.weeks ?? [];
  const avg = (rows: DieselRow[]) => (rows.length ? sum(rows, (r) => r.national) / rows.length : 0);
  const dieselNow = avg(weeks.filter((w) => dateStrToDay(w.weekEnding) >= mtd.fromDay));
  const dieselPrev = avg(weeks.filter((w) => dateStrToDay(w.weekEnding) < mtd.fromDay && dateStrToDay(w.weekEnding) >= lastMonth.fromDay));

  const rows = lanes.data?.rows ?? [];
  const hubsNow = hubBreakdown(rows.filter((r) => r.week === 0));
  const worst = [...hubsNow].sort((a, b) => b.deadhead - a.deadhead)[0];
  const hubLoads = await ctx.call<{ loads: LoadRow[] }>("mcleod.getLoads", { from: dayToDateStr(-7), to: dayToDateStr(-1), hubId: worst.hubId });
  const extraEmpty = sum((hubLoads.data?.loads ?? []).filter((l) => l.emptyReturn), (l) => l.emptyMiles);
  const extraCost = emptyMileCost(extraEmpty);

  const deltas = COST_CATEGORIES.map((c) => ({ c, d: cur.perMile[c] - prev.perMile[c] })).sort((a, b) => b.d - a.d);
  const c = (v: number) => `${v >= 0 ? "+" : "-"}${Math.abs(v * 100).toFixed(1)}¢`;
  const top = deltas[0];
  const second = deltas.filter((x) => x.c !== top.c && x.c !== "other")[0];
  const flat = deltas.filter((x) => x.c !== top.c && x.c !== second.c).map((x) => `${COST_LABELS[x.c].toLowerCase()} ${c(x.d)}`);
  const base = config.kpis.costPerMile.baseline;
  const answer =
    `Cost per mile is **$${cur.cpm.toFixed(2)}** month to date. The baseline is $${base.toFixed(2)}, and last month closed at $${prev.cpm.toFixed(2)}.\n` +
    `What is driving it, in order:\n` +
    `- **${COST_LABELS[top.c]}: ${c(top.d)} per mile.** Diesel averaged $${dieselNow.toFixed(2)} a gallon this month against $${dieselPrev.toFixed(2)} last month. Fuel card spend over the last 7 days was ${usd(fuel.data?.summary.spend ?? 0)}.\n` +
    `- **${worst.hub} empty miles.** ${num(extraEmpty)} miles came back with no freight last week, roughly ${usdRound(extraCost)} of cost with no revenue behind it. Empty miles do not raise cost per total mile on their own. They are the largest cost in the month you can remove.\n` +
    `- **${COST_LABELS[second.c]}: ${c(second.d)} per mile.** ${wo.data?.outOfServiceUnits ?? 0} trucks are out of service and open work orders total ${usd(wo.data?.estCost ?? 0)}.\n` +
    `- The rest is close to flat: ${flat.join(", ")}.`;
  return {
    answer,
    reasoning: "Added up operating cost by category for the month to date and for last month, and divided each by miles run. Fuel shows the largest change per mile, and the diesel benchmark confirms prices rose. I then checked empty miles by hub and open maintenance work to explain the rest.",
    links: [{ label: "Operations: cost per mile", href: "/directors/operations?tab=cost#kpis" }],
    facts: { cpm: cur.cpm, prev: prev.cpm, topCategory: COST_LABELS[top.c], topDelta: top.d, dieselNow, dieselPrev, hub: worst.hub, extraEmpty, extraCost },
  };
};

/** Intent 9. "Any fuel card problems?" */
export const fuelPlan: Plan = async (ctx) => {
  const fuel = await ctx.call<FuelResult>("wex.getFuelTransactions", { from: dayToDateStr(-7), to: dayToDateStr(-1) });
  const flag = fuel.data?.flags[0];
  const n = fuel.data?.summary.transactions ?? 0;
  if (!flag) {
    return { answer: `Nothing stands out. I checked ${num(n)} fuel card transactions from the last 7 days and found no fills that were close in time but far apart in place.`, reasoning: "Scanned every card for two fills under an hour apart in different places. None found.", facts: { flagged: 0 } };
  }
  const where = await ctx.call<{ vehicles: VehiclePosition[] }>("samsara.getVehicleLocations", { units: [flag.unit], at: flag.at[1] });
  const truckAt = where.data?.vehicles[0]?.location;
  const approval = pending((t, title) => !t && /fuel card/i.test(title ?? ""));
  const answer =
    `One card is worth a look. The other ${num(n - 2)} transactions in the last 7 days look normal.\n` +
    `- Card **${flag.cardId}** (unit ${flag.unit}) shows two fills ${flag.minutesApart} minutes apart on ${formatWeekday(flag.at[0])}.\n` +
    `- ${flag.gallons[0].toFixed(1)} gallons in ${flag.locations[0]} at ${formatTime(flag.at[0])}, then ${flag.gallons[1].toFixed(1)} gallons in ${flag.locations[1]} at ${formatTime(flag.at[1])}.\n` +
    (truckAt ? `- The truck's own location data puts it in ${truckAt} at the time of the second fill.\n` : "") +
    `- There may be a simple explanation, such as a second truck fueled on the same card. I am flagging it, not drawing a conclusion.` +
    (approval && ctx.role==="ceo" ? `\nA request to put the card on review is waiting in approvals (${approval.id}).` : "");
  return {
    answer,
    reasoning: "Scanned the week's fuel card purchases for two fills on one card under an hour apart in different places. One pair matched. I then checked where the truck was at the time of the second fill.",
    links: ctx.role === "ceo" ? [{label:"Review fuel activity", href:"/directors/finance"}] : [{label:"Track unit " + flag.unit, href:"/fleet?unit=" + flag.unit}],
    facts: { flagged: 1, cardId: flag.cardId, unit: flag.unit, minutesApart: flag.minutesApart, locations: flag.locations },
  };
};

/** Intent 6. "Show me driver payroll" */
export const payrollPlan: Plan = async (ctx) => {
  const check = await ctx.call<never>("contpaqi.getPayrollSummary", {});
  if (check.status !== "denied") {
    return { answer: "I could not verify payroll access. No records are available.", reasoning: "The role check did not complete." };
  }
  return {
    answer: `I can’t show payroll in the ${roleLabel(ctx.role)} view. I logged the access check without reading any records. The copy excludes identity numbers, salaries and bank details.`,
    reasoning: "The gateway checked your role and recorded the denial in the audit log. The SQL copy excludes identity numbers, salaries and bank details.",
    denied: {
      asked: /driver/i.test(ctx.question) ? "Driver payroll" : "Payroll access",
      reason: check.message ?? "Payroll access requires the Payroll role.",
      whoCanApprove: "Neither demo role can grant access. Contact your payroll team.",
    },
  };
};
void pct;
