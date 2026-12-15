import { runPlan } from "@/lib/agents/run";
import { num, pct, usd } from "@/lib/format";
import { businessView, type BusinessView } from "@/lib/kpi/business";
import { dayToDateStr } from "@/lib/time";
import type { CostRow, LaneSummaryRow, LoadRow } from "@/lib/tools/catalog";
import type { Role } from "@/lib/tools/types";

export async function loadBusiness(role: Role) {
  if (role !== "ceo") throw new Error("Business performance is available to the CEO.");
  const range = { from: dayToDateStr(-84), to: dayToDateStr(-1) };
  let view: BusinessView | undefined;
  const { trace } = await runPlan({
    role, actor: "finance_director", trigger: "Reconcile linehaul revenue and customer contribution", instant: true,
    plan: async ctx => {
      const [summary, costs, detail] = await Promise.all([
        ctx.call<{ rows: LaneSummaryRow[] }>("mcleod.getLaneSummary", { ...range, bucket: "week" }),
        ctx.call<{ rows: CostRow[] }>("onprem_sql.getCostLedger", range),
        ctx.call<{ loads: LoadRow[]; totalRecords?: number; previewOnly?: boolean }>("mcleod.getLoads", {
          from: dayToDateStr(-28), to: range.to, status: "delivered",
        }),
      ]);
      if (!summary.data || !costs.data || !detail.data) throw new Error("Revenue or cost details unavailable.");
      view = businessView(summary.data.rows, costs.data.rows, detail.data.loads);
      // Retain the trace's three-row preview and original count only. The customer
      // view is already aggregated. Never truncate the source adapter’s array.
      detail.data = { totalRecords: detail.data.loads.length, previewOnly: true, loads: detail.data.loads.slice(0, 3) };
      return {
        reasoning: "I priced delivered loads at the contract rate per loaded mile, then multiplied the last four weeks of sales by 13 to estimate a 52-week pace at the same volume and rates. I spread each day’s operating ledger across loaded and empty miles, then reconciled four weeks of customer totals to the fleet. Fuel, payroll and tolls are already in the ledger.",
        answer: `The last **${num(view.current.loads)} delivered loads** generated **${usd(view.current.revenue)}** in four weeks, an annualized linehaul pace of **${usd(view.annualFleetRevenue)}**. The estimated operating contribution was **${usd(view.current.contribution)}** at a ${pct(view.current.operatingRatio)} operating ratio. The top three customers accounted for ${pct(view.topShare)} of sales.`,
      };
    },
  });
  if (!view) throw new Error("Missing business view.");
  return { view, traceId: trace.id };
}
