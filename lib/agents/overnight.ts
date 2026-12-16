// The seeded "overnight run". Agents call tools through the registry, exactly as they
// would live, and what they find becomes the exceptions, approvals, missing-data
// requests, and the morning brief. Nothing on the CEO Brief is typed in by hand.
import { config } from "@/lib/config";
import { pct, usdRound } from "@/lib/format";
import { kpiStatus } from "@/lib/kpi";
import { crossBorderWatchPlan, argusMissingPlan, detentionMissingPlan, tireMissingPlan } from "@/lib/agents/plans/governance";
import { costPlan, fuelPlan, underpricedPlan } from "@/lib/agents/plans/money";
import { deadheadPlan, workforcePlan } from "@/lib/agents/plans/operations";
import { runPlan, type Plan } from "@/lib/agents/run";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useAuditStore } from "@/lib/store/audit";
import type { BriefSentence, Brain } from "@/lib/store/session";
import type { LoadRow } from "@/lib/tools/catalog";
import { callTool, registryRng } from "@/lib/tools/registry";
import { HOUR, TODAY0 } from "@/lib/time";
import type { Exception, MissingDataRequest, Severity, Trace } from "@/lib/types";

const at = (hour: number, minute = 0) => new Date(TODAY0 + hour * HOUR + minute * 60_000);

export async function runOvernight(): Promise<Brain> {
  const run = async (actor: string, time: Date, trigger: string, plan: Plan) =>
    runPlan({ trigger, role: "ceo", actor, plan, instant: true, seeded: true, now: time, propose: true });
  // A load id the cross-border agent can draft a filing for. Read through the registry like everything else.
  const probe = await callTool<unknown, { manifests: { loadId: string; status: string }[] }>("borderconnect.getManifestStatus", {}, { role: "ceo", actor: "emanifest_prep", now: at(1, 55), rng: registryRng, instant: true, seeded: true });
  const seededLoad = probe.data?.manifests.find((m) => m.status === "draft_ready" && m.loadId !== "L-20417")?.loadId ?? "";

  const dead = await run("deadhead_analyst", at(2, 0), "Nightly deadhead check", deadheadPlan);
  const work = await run("capacity_planner", at(2, 30), "Nightly capacity check, next four weeks", workforcePlan);
  const price = await run("rate_index_monitor", at(3, 0), "Nightly rate index check", underpricedPlan);
  const fuel = await run("fuel_spend", at(3, 30), "Nightly fuel card check", fuelPlan);
  const cost = await run("cost_per_mile", at(4, 0), "Nightly cost per mile check", costPlan);
  const border = await run("emanifest_prep", at(4, 20), "Cross-border manifest check", crossBorderWatchPlan(seededLoad));
  const tire = await run("tire_program", at(4, 40), "Weekly tire cost per mile", tireMissingPlan);
  const detention = await run("ontime_tracker", at(4, 50), "Why are deliveries late?", detentionMissingPlan);
  const argus = await run("lane_profitability", at(4, 55), "Nightly lane profitability", argusMissingPlan);

  // Seeded approval 4: a generic request with no tool behind it.
  const ff = fuel.result.facts as { flagged: number; cardId?: string; unit?: string; minutesApart?: number; locations?: string[] };
  if (ff.flagged) {
    useApprovalsStore.getState().add({
      title: `Put fuel card ${ff.cardId} on review`, agentId: "fuel_spend", directorSlug: "finance", args: { cardId: ff.cardId, unit: ff.unit },
      change: `Would mark card ${ff.cardId} (unit ${ff.unit}) for review and ask the hub manager to check the two receipts. The card stays active.`,
      rationale: `Two fills ${ff.minutesApart} minutes apart in ${ff.locations?.join(" and ")}. Worth a look. There may be a simple explanation.`,
      risk: "low", traceId: fuel.trace.id, createdAt: at(3, 31).toISOString(), seeded: true,
    });
  }

  const d = dead.result.facts as { fleetPct: number; hub: string; hubPct: number; cost: number; customer?: string; oldDay?: string; newDay?: string; lanes: string[] };
  const w = work.result.facts as { fleet: number; hub?: string; hubPct?: number; timeOff?: number; trucksInShop?: number; gapLoads?: number };
  const p = price.result.facts as { count: number; total: number; proposed: number; proposedDelta?: number };
  const c = cost.result.facts as { cpm: number; topCategory: string; dieselNow: number; dieselPrev: number; hub: string };
  const b = border.result.facts as { drafted: number; loadId?: string };
  const k = config.kpis;
  const sev = (s: ReturnType<typeof kpiStatus>): Severity => (s === "off_target" ? "high" : s === "watch" ? "medium" : "low");

  const exceptions: Exception[] = [];
  const ex = (e: Omit<Exception, "id" | "rank" | "createdAt">, t: Trace) => exceptions.push({ ...e, id: `EX-${exceptions.length + 1}`, rank: exceptions.length + 1, createdAt: t.at });
  ex({ directorSlug: "operations", agentId: "deadhead_analyst", severity: sev(kpiStatus("deadhead", d.hubPct)), kpi: "Deadhead %", systems: ["mcleod", "pcmiler"], traceId: dead.trace.id,
    title: `Deadhead at ${d.hub} is ${pct(d.hubPct)}`,
    summary: `Fleet deadhead is ${pct(d.fleetPct)} against a ${pct(k.deadhead.target)} target. ${d.lanes.length} ${d.hub} lanes came back empty on ${d.oldDay ?? "Thursday"}. About ${usdRound(d.cost)} for the week.` }, dead.trace);
  if (w.hub) {
    ex({ directorSlug: "operations", agentId: "capacity_planner", severity: sev(kpiStatus("workforce105", w.hubPct ?? 0)), kpi: "Workforce 105", systems: ["mcleod", "tmt", "samsara"], traceId: work.trace.id,
      title: `${w.hub} projects to ${pct(w.hubPct ?? 0)} next week`,
      summary: `${w.timeOff} drivers off and ${w.trucksInShop} trucks in the shop. The gap to ${k.workforce105.target}% is ${w.gapLoads} slots.${(w.hubPct ?? 0) >= 100 ? " Booked loads are covered." : ""}` }, work.trace);
  }
  ex({ directorSlug: "finance", agentId: "cost_per_mile", severity: sev(kpiStatus("costPerMile", c.cpm)), kpi: "Cost per mile", systems: ["onprem_sql", "wex", "eia", "tmt"], traceId: cost.trace.id,
    title: `Cost per mile is $${c.cpm.toFixed(2)} month to date`,
    summary: `Baseline is $${k.costPerMile.baseline.toFixed(2)}. Diesel is up from $${c.dieselPrev.toFixed(2)} to $${c.dieselNow.toFixed(2)} a gallon. ${c.hub} empty miles are the second driver.` }, cost.trace);
  const quoteScope = p.proposed && p.proposedDelta !== undefined
    ? `The request covers ${p.proposed} of ${p.count} lanes. At current volume, those quotes would add about ${usdRound(p.proposedDelta)} in annual revenue.`
    : "No quotes are awaiting review.";
  if (p.count) {
    ex({ directorSlug: "pricing", agentId: "rate_index_monitor", severity: "medium", kpi: "Rate index", systems: ["mcleod", "dat"], traceId: price.trace.id,
      title: `${p.count} premium lanes price below sample DAT rates`,
      summary: quoteScope }, price.trace);
  }
  if (b.loadId) {
    ex({ directorSlug: "crossborder", agentId: "emanifest_prep", severity: "medium", kpi: "Manifests on time", systems: ["borderconnect", "mcleod"], traceId: border.trace.id,
      title: `eManifest for ${b.loadId} is drafted and waiting`,
      summary: "Rehearsal only. BorderConnect access is unconfirmed. Check the draft against dispatch and driver records." }, border.trace);
  }
  if (ff.flagged) {
    ex({ directorSlug: "finance", agentId: "fuel_spend", severity: "low", kpi: "Fuel spend", systems: ["wex", "samsara"], traceId: fuel.trace.id,
      title: `Fuel card ${ff.cardId} is worth a look`,
      summary: `Two fills ${ff.minutesApart} minutes apart in ${ff.locations?.join(" and ")}. Check both receipts before drawing a conclusion.` }, fuel.trace);
  }
  const order: Severity[] = ["high", "medium", "low"];
  exceptions.sort((x, y) => order.indexOf(x.severity) - order.indexOf(y.severity) || x.rank - y.rank).forEach((e, i) => { e.rank = i + 1; });

  const missing: MissingDataRequest[] = [
    { id: "MD-1", agentId: "tire_program", directorSlug: "maintenance", text: tire.result.answer, ask: "Confirm history available from the TMT API and planned SQL views.", systems: ["tmt"], traceId: tire.trace.id },
    { id: "MD-2", agentId: "ontime_tracker", directorSlug: "operations", text: detention.result.answer, ask: "Tell me who records detention, or where it lives.", systems: ["mcleod"], traceId: detention.trace.id },
    { id: "MD-3", agentId: "lane_profitability", directorSlug: "pricing", text: argus.result.answer, ask: "Decide whether Argus TPS should be connected.", systems: ["argus"], traceId: argus.trace.id },
  ];

  // Morning brief: each sentence is built from an agent's findings and points back to its tool calls.
  const pendingCount = useApprovalsStore.getState().approvals.filter((a) => a.status === "pending").length;
  const parts: (BriefSentence & { trace?: Trace })[] = [
    { directorSlug: "operations", trace: dead.trace, text: `Fleet deadhead ran ${pct(d.fleetPct)} over the last 7 days against your ${pct(k.deadhead.target)} target. ${d.hub} is the reason, at ${pct(d.hubPct)}: ${d.customer ?? "a customer"} moved its pickups from ${d.oldDay} to ${d.newDay}, and ${d.lanes.length} outbound lanes came back empty.` },
    ...(w.hub ? [{ directorSlug: "operations", trace: work.trace, text: `${w.hub} projects to ${pct(w.hubPct ?? 0)} of demand next week, short of Workforce 105, with ${w.timeOff} drivers on time off and ${w.trucksInShop} trucks in the shop.` }] : []),
    { directorSlug: "finance", trace: cost.trace, text: `Cost per mile is $${c.cpm.toFixed(2)} month to date against the $${k.costPerMile.baseline.toFixed(2)} baseline. ${c.topCategory} is the main driver, with diesel up to $${c.dieselNow.toFixed(2)} a gallon.` },
    ...(p.count ? [{ directorSlug: "pricing", trace: price.trace, text: `${p.count} lanes run above ${k.premiumLane.minOnTime}% on time but are priced under ${k.premiumLane.maxRateIndex}% of market. ${quoteScope}` }] : []),
    { directorSlug: "finance", trace: ff.flagged ? fuel.trace : undefined, text: `${ff.flagged ? "One fuel card is worth a look. " : ""}${pendingCount} decisions were pending at briefing time.` },
  ];
  const briefId = "trace_brief";
  const briefTrace: Trace = {
    id: briefId, trigger: "Morning brief", role: "ceo", actor: config.ceoAgent.id, at: at(5, 45).toISOString(),
    calls: parts.flatMap((s) => s.trace?.calls ?? []),
    reasoning: "The AI CEO does not call source systems for the brief. It reads what each director's agents found overnight and writes one or two sentences per finding. Every number in the brief comes from the tool calls listed here.",
    answer: parts.map((s) => s.text).join(" "),
    sentences: parts.map((s) => ({ text: s.text, callIds: s.trace?.calls.map((x) => x.callId) ?? [] })),
  };
  const audit = useAuditStore.getState();
  audit.putTrace(briefTrace);
  audit.add({ at: briefTrace.at, actor: config.ceoAgent.id, role: "ceo", action: "Agent run: Morning brief", result: "answered", traceId: briefId, session: false, detail: `${briefTrace.calls.length} tool calls behind ${parts.length} sentences` });

  return { ready: true, exceptions, brief: { lostBackhauls: d.lanes.length, sentences: parts.map(({ text, directorSlug }) => ({ text, directorSlug })), traceId: briefId }, missing };
}
export type { LoadRow };
