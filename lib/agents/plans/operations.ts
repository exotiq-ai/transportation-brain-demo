import { config } from "@/lib/config";
import { cents, list, num, pct, usdRound } from "@/lib/format";
import { emptyMileCost, sum } from "@/lib/kpi";
import { capacityScenario, matchedHolds } from "@/lib/kpi/dispatch";
import { capacityView, fleetWorkforce, hubBreakdown, weeklySeries } from "@/lib/kpi/derive";
import { useApprovalsStore } from "@/lib/store/approvals";
import type { AvailabilityRow, DemandRow, LaneSummaryRow, LoadRow, ScheduleChangeRow, VehiclePosition } from "@/lib/tools/catalog";
import { dayToDateStr, formatDate, formatTime, formatWeekday } from "@/lib/time";
import type { WorkOrder } from "@/lib/types";
import type { Plan } from "@/lib/agents/run";

void cents;
const pending = (toolId: string) => useApprovalsStore.getState().approvals.find((a) => a.toolId === toolId && a.status === "pending");

/** Intent 1. "Where is truck 4417?" */
export const truckPlan = (unit: string): Plan => async (ctx) => {
  const loc = await ctx.call<{ vehicles: VehiclePosition[] }>("samsara.getVehicleLocations", { units: [unit] });
  const v = loc.data?.vehicles[0];
  if (!v) {
    return {
      answer: `I do not see a unit **${unit}** in the fleet. Unit numbers here run from 4100 to ${4100 + config.fleet.trucks - 1}.`,
      reasoning: "Looked up the unit number in the telematics system. Nothing came back, so there is no location to report.",
    };
  }
  const loads = await ctx.call<{ loads: LoadRow[] }>("mcleod.getLoads", { unit, status: "in_transit" });
  const load = loads.data?.loads.find((l) => l.unit === unit);
  const ping = formatTime(v.lastPingAt);
  let answer: string;
  if (load) {
    const sameDay = formatDate(load.deliverAt) === formatDate(ctx.now);
    answer =
      `Truck **${unit}** is ${v.location}, moving at ${v.speedMph} mph. Last ping ${ping}.\n` +
      `- Load: **${load.id}**, ${load.lane}, ${num(load.loadedMiles)} miles.\n` +
      `- Customer: ${load.customer}.\n` +
      `- ETA: **${formatTime(load.deliverAt)} ${sameDay ? "today" : formatWeekday(load.deliverAt)}**. ${load.onTime ? "On schedule." : "Running behind its appointment."}\n` +
      `- Driver: ${v.driver}, ${v.hoursRemaining.toFixed(1)} hours left to drive.`;
  } else {
    const what = v.status === "in_shop" ? "in the shop" : v.status === "at_hub" ? "parked at its hub" : "running empty";
    answer = `Truck **${unit}** is ${what}: ${v.location}. Last ping ${ping}. It has no load assigned right now. Driver: ${v.driver}. Home hub: ${v.hub}.`;
  }
  return {
    answer,
    reasoning: "Looked up the unit's last ping in the telematics system, then matched the unit to its current load in the TMS. The ETA is that load's scheduled delivery time.",
    links: [{ label: "Track on map", href: `/fleet?unit=${unit}` }, { label: "Open fleet snapshot", href: `/directors/operations?unit=${unit}#fleet` }],
    facts: { unit, location: v.location, loadId: load?.id },
  };
};

/** Intent 2. "Why is deadhead up this week?" */
export const deadheadPlan: Plan = async (ctx) => {
  const summary = await ctx.call<{ rows: LaneSummaryRow[] }>("mcleod.getLaneSummary", { from: dayToDateStr(-84), to: dayToDateStr(-1), bucket: "week" });
  const rows = summary.data?.rows ?? [];
  const series = weeklySeries(rows);
  const now = series[series.length - 1];
  const prev = series[series.length - 2];
  const hubs = hubBreakdown(rows.filter((r) => r.week === 0));
  const worst = [...hubs].sort((a, b) => b.deadhead - a.deadhead)[0];
  const others = hubs.filter((h) => h.hubId !== worst.hubId);
  const othersPct = (sum(others, (h) => h.emptyMiles) / sum(others, (h) => h.emptyMiles + h.loadedMiles)) * 100;

  const loads = await ctx.call<{ loads: LoadRow[] }>("mcleod.getLoads", { from: dayToDateStr(-7), to: dayToDateStr(-1), hubId: worst.hubId });
  const empties = (loads.data?.loads ?? []).filter((l) => l.emptyReturn);
  const laneIds = [...new Set(empties.map((l) => l.laneId))];
  const changes = await ctx.call<{ changes: ScheduleChangeRow[] }>("mcleod.getCustomerScheduleChanges", { since: dayToDateStr(-21) });
  const change = changes.data?.changes.find((c) => c.laneIds.some((id) => laneIds.includes(id)));
  const miles: Record<string, number> = {};
  for (const id of laneIds) miles[id] = (await ctx.call<{ practicalMiles: number }>("pcmiler.getRouteMiles", { laneId: id })).data?.practicalMiles ?? 0;

  const emptyMiles = sum(empties, (l) => l.emptyMiles);
  const cost = emptyMileCost(emptyMiles);
  const laneLines = laneIds.map((id) => {
    const ls = empties.filter((l) => l.laneId === id);
    return `${ls[0].lane} (${ls.length} loads, ${num(miles[id])} miles each)`;
  });
  const day = empties[0] ? formatWeekday(empties[0].deliverAt) : "Thursday";

  if (ctx.propose && laneIds.length) {
    const planned = await ctx.call<{ loads: LoadRow[] }>("mcleod.getLoads", { status: "planned", laneIds }, { actor: "dispatch_monitor" });
    const pickTwo = (planned.data?.loads ?? []).filter((l, i, a) => a.findIndex((x) => x.laneId === l.laneId) === i).slice(0, 2);
    const saved = sum(pickTwo, (l) => l.loadedMiles);
    await ctx.call("mcleod.reassignLoad", {
      loadIds: pickTwo.map((l) => l.id),
      plan: `Move two of tomorrow's ${worst.hub} loads to trucks that already have freight coming back, so they do not return empty. Saves about ${num(saved)} empty miles (${usdRound(emptyMileCost(saved))}).`,
    }, {
      actor: "dispatch_monitor",
      approval: { directorSlug: "operations", risk: "medium", rationale: `${worst.hub} ran ${pct(worst.deadhead)} deadhead because ${change?.customer ?? "a customer"} moved its pickup day. The same lanes will return empty again tomorrow unless loads are moved.` },
    });
  }
  const approval = pending("mcleod.reassignLoad");

  const answer =
    `Fleet deadhead is **${pct(now.deadhead)}** over the last 7 days, up from ${pct(prev.deadhead)} the week before. The target is ${pct(config.kpis.deadhead.target)}.\n` +
    `The rise is at **${worst.hub}**, which ran **${pct(worst.deadhead)}**. The other hubs averaged ${pct(othersPct)}.\n` +
    `- Lanes: ${list(laneLines)} came back empty last ${day}.\n` +
    (change ? `- Cause: ${change.customer} moved its pickups from ${change.oldPickupDay} to ${change.newPickupDay}, effective ${formatDate(`${change.effective}T12:00:00Z`)}. ${change.note}\n` : "") +
    `- Cost: ${num(emptyMiles)} empty miles at $${config.kpis.costPerMile.baseline.toFixed(2)} is about **${usdRound(cost)}** for the week, or ${usdRound(cost * 52)} a year if nothing changes.\n` +
    (approval ? `- A fix is waiting for your approval (${approval.id}): ${approval.title}.` : `- No fix is waiting in approvals right now.`);
  return {
    answer,
    reasoning: `Compared this week's empty miles with the last twelve weeks, then broke the week down by hub. ${worst.hub} stood out, so I pulled its loads and found the ones that returned with no freight. A customer schedule change on the same lanes explains the pattern. Cost is empty miles times the $${config.kpis.costPerMile.baseline.toFixed(2)} baseline.`,
    links: [{ label: "Open approvals", href: "/approvals" }, { label: "Operations: deadhead", href: "/directors/operations#kpis" }],
    facts: { fleetPct: now.deadhead, prevPct: prev.deadhead, hub: worst.hub, hubPct: worst.deadhead, lanes: laneLines, emptyMiles, cost, customer: change?.customer, oldDay: change?.oldPickupDay, newDay: change?.newPickupDay },
  };
};

/** Intent 4. "Will we hit Workforce 105 next week?" */
export const workforcePlan: Plan = async (ctx) => {
  const a = await ctx.call<{ weeks: AvailabilityRow[] }>("mcleod.getDriverAvailability", { fromWeek: 1, toWeek: 4 });
  const d = await ctx.call<{ weeks: DemandRow[] }>("mcleod.getDemandForecast", { fromWeek: 1, toWeek: 4 });
  const view = capacityView(a.data?.weeks ?? [], d.data?.weeks ?? []);
  const next = view.filter((v) => v.weekOffset === 1);
  const fleet = fleetWorkforce(view, 1);
  const target = config.kpis.workforce105.target;
  const short = next.filter((v) => Number(v.pct.toFixed(1)) < target).sort((x, y) => x.pct - y.pct);
  const weekOf = next[0] ? formatDate(`${next[0].weekStart}T12:00:00Z`) : "";
  if (!short.length) {
    return {
      answer: `Yes. Next week (week of ${weekOf}) every hub projects at or above ${target}%. The fleet is at **${pct(fleet)}**.`,
      reasoning: "Compared driver capacity with contracted demand for each hub next week. Every hub clears the target.",
      facts: { fleet },
    };
  }
  const w = short[0];
  const wo = await ctx.call<{ workOrders: WorkOrder[] }>("tmt.getWorkOrders", { hubId: w.hubId, outOfServiceOnly: true });
  const orders = wo.data?.workOrders ?? [];
  const units = [...new Set(orders.map((o) => o.unit))];
  const gps = units.length ? await ctx.call<{ vehicles: VehiclePosition[] }>("samsara.getVehicleLocations", { units }) : undefined;
  const shop = matchedHolds(orders, gps?.data?.vehicles ?? []);
  const back = shop.map((s) => `${s.unit} (${s.type.toLowerCase()}, back ${s.expectedBackAt ? formatDate(s.expectedBackAt) : "unknown"})`);
  const scenario = capacityScenario(next, w, shop);
  const answer =
    `Not at every hub. Next week (week of ${weekOf}) the fleet projects to **${pct(fleet)}**, and **${w.hub}** to **${pct(w.pct)}** against the ${target}% target.\n` +
    `- ${w.hub}: capacity for ${num(w.capacityLoads)} loads against ${num(w.demandLoads)} contracted. That is ${num(w.gapLoads)} loads short of ${target}%.\n` +
    `- Why: ${w.timeOff} drivers on time off, ${w.trucksInShop} trucks in the shop, and ${w.hosLimited} drivers limited by hours of service.\n` +
    (back.length ? `- TMT holds matched in Samsara: ${list(back)}.\n` : "") +
    `- Other hubs can spare **${scenario.available} loads** without dropping below ${target}%. ` +
    (scenario.balanced
      ? `Moving ${scenario.incoming} slots and getting ${scenario.selection.units.length} trucks cleared by Monday would bring ${w.hub} to **${pct(scenario.projected)}** without hiring. Confirm release dates with the shop first.`
      : `Review dispatch options and shop availability before promising additional work.`);
  return {
    answer,
    reasoning: `Divided available driver capacity by contracted demand for each hub and week. ${w.hub} is the only hub under ${target}% next week. I matched ${shop.length} of ${units.length} TMT units to Samsara by unit, hub, shop status and absence of an active load. Unmatched units cannot contribute slots. Only Maintenance can confirm release.`,
    links: [{ label: "Open Workforce 105 planner", href: "/directors/operations?tab=workforce#kpis" }],
    facts: { fleet, hub: w.hub, hubPct: w.pct, timeOff: w.timeOff, trucksInShop: w.trucksInShop, hosLimited: w.hosLimited, gapLoads: w.gapLoads, weekOf },
  };
};
