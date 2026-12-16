import type { Plan, PlanResult } from "@/lib/agents/run";
import { config, hubById } from "@/lib/config";
import { list, num, pct, signed, usd, usd2 } from "@/lib/format";
import { matchManifests, shopCarryover } from "@/lib/kpi/department";
import { priceScenario, pricingBook } from "@/lib/kpi/pricing";
import { canSeeDirector } from "@/lib/permissions";
import { calendarWeekStartDay, dayLabel, dayToDateStr, formatDateTime, monthToDate } from "@/lib/time";
import type { CostRow, FuelResult, LaneSummaryRow, LoadRow, ManifestRow, MarketRateRow, VehiclePosition } from "@/lib/tools/catalog";
import type { WorkOrder } from "@/lib/types";

const days = (n: number) => ({ from: dayToDateStr(-n), to: dayToDateStr(-1) });
const track = (unit: string) => ({ label: `Track unit ${unit}`, href: `/fleet?unit=${unit}` });
const missing = (what: string): PlanResult => ({
  answer: `I could not verify ${what} from the available records.`,
  reasoning: "A required data source did not return usable records. I stopped before estimating the result.",
});

const restricted = (what: string): PlanResult => ({
  answer: `${what} is available to the CEO.`,
  reasoning: "The role check stopped this department review before any data was requested.",
  denied: { asked: what, reason: "The VP Operations view does not include this department’s financial model.", whoCanApprove: "The CEO can review the figures and decide who else should have access." },
});

export const liftPlan: Plan = async (ctx) => {
  if (!canSeeDirector(ctx.role, "pricing")) return restricted("Fleet revenue modeling");
  const { mtd } = monthToDate();
  const summary = await ctx.call<{ rows: LaneSummaryRow[] }>("mcleod.getLaneSummary", { ...days(28), bucket: "week" });
  const dat = await ctx.call<{ rates: MarketRateRow[] }>("dat.getMarketRates", { weeks: 12 });
  const cost = await ctx.call<{ rows: CostRow[] }>("onprem_sql.getCostLedger", { from: dayToDateStr(mtd.fromDay), to: dayToDateStr(mtd.toDay) });
  if (!summary.data || !dat.data || !cost.data?.rows.length) return missing("the revenue projection");
  const book = pricingBook(summary.data.rows, dat.data.rates, cost.data.rows);
  const ids = book.lanes.map(l => l.laneId);
  if (!ids.length) return missing("eligible premium lanes");
  const model = priceScenario(book, ids, { marketPct: 100, retainedPct: 100 });
  const { min, max } = config.kpis.revenueLift;
  return {
    answer: `Matching **sample DAT rates** on **${ids.length} premium lanes** adds **${usd(model.delta)} a year** at unchanged volume. That’s ${signed(model.laneLift, 1, "%")} on these lanes but **${signed(model.fleetLift, 2, "%")} fleetwide** against the ${min}–${max}% goal.\n` +
      `Estimated lane margin moves from ${pct(model.oldMargin)} to ${pct(model.newMargin)}. Revenue breaks even at about ${pct(model.breakEven)} of current volume. Here’s the remaining gap across the other ${model.remainingLanes} lanes.`,
    reasoning: "I matched four weeks of McLeod service to sample DAT benchmarks, rounded proposed rates to cents and annualized loaded miles over 52 weeks. I applied the current fleet cost per total mile to both loaded and empty miles. Fleet lift divides the added revenue by revenue from all lanes.",
    table: {
      columns: ["Fleet goal", "Annual gap", "Extra per loaded mile"], align: ["left", "right", "right"],
      rows: model.gaps.map(g => [pct(g.goal, 0), usd(g.shortfall), g.perMile === undefined ? "—" : usd2(g.perMile)]),
    },
    links: [{ label: "Stress-test rate and volume", href: "/directors/pricing" }],
    facts: { fleetLift: model.fleetLift, delta: model.delta, breakEven: model.breakEven },
  };
};

export const latePlan: Plan = async (ctx) => {
  const dispatch = await ctx.call<{ loads: LoadRow[] }>("mcleod.getLoads", { status: "in_transit" });
  if (!dispatch.data) return missing("current delivery risk");
  const late = dispatch.data.loads.filter(l => !l.onTime).sort((a, b) => a.deliverAt.localeCompare(b.deliverAt));
  const gps = await ctx.call<{ vehicles: VehiclePosition[] }>("samsara.getVehicleLocations", { units: late.map(l => l.unit) });
  const units = new Map(gps.data?.vehicles.map(v => [v.currentLoadId, v]));
  const first = late[0];
  const premium = late.filter(l => l.customerTier === "premium").length;
  return {
    answer: first ? `**${late.length} of ${dispatch.data.loads.length} active loads** are behind schedule, including **${premium}** for premium customers.\nCheck **${first.id}** for ${first.customer} first. It has the earliest ETA, ${formatDateTime(first.deliverAt)} ET. Confirm the receiving window with dispatch.` +
      (late.length > 6 ? "\nShowing the six earliest ETAs." : "") : "No active loads are behind schedule.",
    reasoning: "I filtered in-transit McLeod loads using the same schedule flag as the fleet map. I matched each to the current Samsara load ID and sorted by ETA. The flag does not say how many minutes late a delivery will be.",
    table: first ? {
      columns: ["Load", "Unit", "Last position", "ETA · ET"], rows: late.slice(0, 6).map(l =>
        [l.id, l.unit, units.get(l.id)?.location ?? "Unverified", formatDateTime(l.deliverAt)]),
    } : undefined,
    links: [{ label: "Map delayed loads", href: "/fleet?status=late" }, ...(first ? [track(first.unit)] : [])],
    facts: { count: late.length, premium },
  };
};

export const shopPlan: Plan = async (ctx) => {
  const orders = await ctx.call<{ workOrders: WorkOrder[] }>("tmt.getWorkOrders", { outOfServiceOnly: true });
  if (!orders.data) return missing("shop availability");
  const out = orders.data.workOrders;
  const gps = await ctx.call<{ vehicles: VehiclePosition[] }>("samsara.getVehicleLocations", { units: out.map(o => o.unit) });
  const checked = new Set(gps.data?.vehicles.filter(v => v.status === "in_shop").map(v => v.unit));
  const carry = shopCarryover(out);
  const hubs = [...new Set(carry.map(o => hubById(o.hubId)?.name ?? o.hubId))];
  const focus = carry.length ? carry : out.slice(0, 6);
  const unmatched = out.filter(o => !checked.has(o.unit)).length;
  return {
    answer: `**${out.length} trucks** are out of service. ` +
      (carry.length ? `**${carry.length} at ${list(hubs)}** have estimated return dates after the ${dayLabel(calendarWeekStartDay(1))} roster cutoff. Check these first before committing next week’s capacity.` : "No estimated return dates extend into next week.") +
      (unmatched ? ` Confirm the status of ${unmatched} unmatched units.` : " Samsara confirms the shop assignments."),
    reasoning: "I checked TMT work orders against Samsara’s current unit status. Scheduled jobs that leave a truck available are excluded. I compared estimated returns with the start of next Monday.",
    table: focus.length ? {
      columns: ["Unit", "Work", "Status", "Return · ET"], rows: focus.map(o => [o.unit, o.type, o.status === "waiting_parts" ? "Waiting for parts" : "In shop", o.expectedBackAt ? formatDateTime(o.expectedBackAt) : "Unconfirmed"]),
    } : undefined,
    links: [{ label: "All units in shop", href: "/fleet?status=in_shop" }, { label: "Check Workforce 105", href: "/directors/operations?tab=workforce#kpis" },
      ...(canSeeDirector(ctx.role, "maintenance") ? [{ label: "Review work orders", href: "/directors/maintenance" }] : [])],
    facts: { out: out.length, carry: carry.length },
  };
};

export const borderPlan = (loadId?: string): Plan => async (ctx) => {
  const customs = await ctx.call<{ manifests: ManifestRow[] }>("borderconnect.getManifestStatus", loadId ? { loadIds: [loadId] } : {});
  if (!customs.data?.manifests.length) return missing(loadId ? `a manifest for ${loadId}` : "the border queue");
  const dispatch = await ctx.call<{ loads: LoadRow[] }>("mcleod.getLoads", { status: "in_transit" });
  const gps = await ctx.call<{ vehicles: VehiclePosition[] }>("samsara.getVehicleLocations", { units: customs.data.manifests.map(m => m.unit) });
  if (!dispatch.data || !gps.data) return missing("border assignments");
  const rows = matchManifests(customs.data.manifests, dispatch.data.loads, gps.data.vehicles);
  const open = rows.filter(r => r.status !== "accepted");
  const ready = open.filter(r => r.ready);
  const missingDraft = open.filter(r => r.status === "not_started");
  const focus = loadId ? rows : open;
  const first = focus[0];
  const status = (r: typeof rows[number]) => r.status === "accepted" ? "Accepted" : r.ready ? "Draft ready" : r.status === "not_started" ? "Not started" : "Check assignment";
  return {
    answer: (loadId ? `**${loadId} · ${status(rows[0])}** for ${rows[0].customer}.` :
      `**${open.length} of ${rows.length} cross-border loads** still need a filing. ${ready.length} drafts match dispatch and telematics, and ${missingDraft.length} have no draft. ${rows.length - open.length} are accepted.`) +
      "\nThis was a status check. No filing or approval request was sent.",
    reasoning: "BorderConnect access is unconfirmed. I checked simulated records against the McLeod load, unit, customer and crossing, then verified the active load on each unit in Samsara. Open items are sorted by delivery ETA. These are document checks, not border wait-time predictions.",
    table: focus.length ? { columns: ["Load", "Unit", "Manifest", "ETA · ET"], rows: focus.map(r => [r.loadId, r.unit, status(r), r.load ? formatDateTime(r.load.deliverAt) : "Unconfirmed"]) } : undefined,
    links: [{ label: "Map border loads", href: "/fleet?status=border" }, ...(canSeeDirector(ctx.role, "crossborder") ? [{ label: "Open border desk", href: first ? `/directors/crossborder?load=${first.loadId}` : "/directors/crossborder" }] : []),
      ...(first ? [track(first.unit)] : [])],
    facts: { total: rows.length, open: open.length, ready: ready.length, missingDraft: missingDraft.length },
  };
};

export const spendPlan: Plan = async (ctx) => {
  if (!canSeeDirector(ctx.role, "finance")) return restricted("Fuel and toll spend review");
  const fuel = await ctx.call<FuelResult>("wex.getFuelTransactions", days(7));
  const tolls = await ctx.call<{ totalTolls: number }>("prepass.getTollActivity", days(7));
  const plan = await ctx.call<{ fleetPct: number }>("xpertfuel.getFuelPlanCompliance", {});
  if (!fuel.data || !tolls.data || !plan.data) return missing("fuel and toll spending");
  const { summary, flags } = fuel.data;
  return {
    answer: `The last seven days show **${usd(summary.spend)} in sample WEX fuel** and **${usd(tolls.data.totalTolls)} in illustrative tolls**. PrePass is outside production.\n` +
      `That covers ${num(summary.gallons)} gallons at ${usd2(summary.avgPricePerGallon)} per gallon. Xpert Fuel reports **${pct(plan.data.fleetPct)}** compliance with the fuel plan. ${flags.length ? "Check the flagged receipts before drawing conclusions." : ""}`,
    reasoning: "I read the last seven full days of fuel purchases and tolls and checked the latest fuel-plan report. The ledger already includes these costs, so I did not add them to operating expense again.",
    links: [{ label: "Open finance", href: "/directors/finance" }, { label: "See cost per mile", href: "/directors/operations?tab=cost#kpis" }],
    facts: { fuel: summary.spend, tolls: tolls.data.totalTolls, compliance: plan.data.fleetPct },
  };
};
