// Scripted questions use the same registry and KPI models as the dashboards.
import { borderPlan, latePlan, liftPlan, shopPlan, spendPlan } from "@/lib/agents/plans/briefing";
import { costPlan, fuelPlan, payrollPlan, underpricedPlan } from "@/lib/agents/plans/money";
import { manifestPlan, needsPlan, upgradesPlan } from "@/lib/agents/plans/governance";
import { deadheadPlan, truckPlan, workforcePlan } from "@/lib/agents/plans/operations";
import type { Plan } from "@/lib/agents/run";

export interface Intent {
  id: string;
  example: string;
  /** Keyword or pattern, and how much it counts. */
  signals: [RegExp, number][];
  /** Which agent answers. */
  actor: string;
  /** Builds the plan. Returns null when the question lacks something the plan needs. */
  build: (q: string) => Plan | null;
}

const unitOf = (q: string) => q.match(/\b(\d{4})\b/)?.[1];
const loadOf = (q: string) => q.match(/\bL-?\s?(\d{5,6})\b/i)?.[1];

// A status check mentioning a load ID must never generate a write request.
const requestsFiling = (q: string) => /^(?:(?:can|could|would) you\s+)?(?:please\s+)?(?:file|submit|queue|send)\b/i.test(q.trim());

export const intents: Intent[] = [
  { id: "truck", example: "Where is truck 4417?", actor: "dispatch_monitor",
    signals: [[/\bwhere\b/, 2], [/\b(truck|unit|tractor)\b/, 2], [/\b\d{4}\b/, 2], [/\blocat/, 2]],
    build: (q) => (unitOf(q) ? truckPlan(unitOf(q)!) : null) },
  { id: "deadhead", example: "Why is deadhead up this week?", actor: "deadhead_analyst",
    signals: [[/dead\s?head/, 5], [/empty miles?/, 4], [/\bempty\b/, 2]], build: () => deadheadPlan },
  { id: "underpriced", example: "Which lanes are underpriced?", actor: "rate_index_monitor",
    signals: [[/under\s?priced?/, 5], [/\brepric/, 4], [/rate index/, 4], [/\bpremium\b/, 2], [/\blanes?\b/, 1], [/\bpric(e|ing)\b/, 2], [/market rate/, 3]],
    build: () => underpricedPlan },
  { id: "workforce", example: "Will we hit Workforce 105 next week?", actor: "capacity_planner",
    signals: [[/workforce/, 5], [/\b105\b/, 3], [/capacity/, 3], [/enough drivers/, 4], [/short.*drivers|drivers.*short/, 3], [/next week/, 1]],
    build: () => workforcePlan },
  { id: "cost", example: "What is driving cost per mile?", actor: "cost_per_mile",
    signals: [[/cost per mile/, 6], [/\bcpm\b/, 5], [/\bcosts?\b/, 2], [/\bdiesel\b/, 2]], build: () => costPlan },
  { id: "payroll", example: "Show me driver payroll", actor: "payroll_summary",
    signals: [[/payroll/, 6], [/\bsalar/, 5], [/\bwages?\b/, 4], [/driver pay\b/, 3], [/\bpaid\b/, 2]], build: () => payrollPlan },
  { id: "manifest", example: "File the eManifest for load L-20417", actor: "emanifest_prep",
    signals: [[/e-?manifest/, 6], [/\bmanifest\b/, 5], [/\bcustoms\b/, 4], [/\bfile\b/, 2], [/\bsubmit\b/, 2]],
    build: (q) => (requestsFiling(q) && loadOf(q) ? manifestPlan(`L-${loadOf(q)}`) : null) },
  { id: "upgrades", example: "What changes when the McLeod and TMT upgrades land?", actor: "ai_ceo",
    signals: [[/upgrades?/, 5], [/\bjanuary\b/, 3], [/\bmcleod\b/, 2], [/\btmt\b/, 2], [/what changes/, 2]], build: () => upgradesPlan },
  { id: "fuel", example: "Any fuel card problems?", actor: "fuel_spend",
    signals: [[/fuel cards?/, 6], [/\bwex\b/, 5], [/\bfuel\b/, 3], [/\bfraud\b/, 4], [/\banomal/, 3], [/\bfills?\b/, 2]], build: () => fuelPlan },
  { id: "needs", example: "What do you need from me?", actor: "ai_ceo",
    signals: [[/need from me/, 6], [/\bapprov/, 3], [/\bdecisions?\b/, 4], [/waiting (on|for) me/, 5], [/what do you need/, 5], [/missing data/, 4]], build: () => needsPlan },
  { id: "late", example: "Which loads are running late?", actor: "dispatch_monitor",
    signals: [[/\b(late|delayed|overdue|behind schedule|running behind)\b/, 3], [/\b(trucks?|loads?|deliver(y|ies)|shipments?|units?)\b/, 1], [/\b(delivery risk|late loads?|delays on the road|who.s late|what.s late|how many (are )?(late|delayed))\b/, 5]],
    build: () => latePlan },
  { id: "shop", example: "Which trucks are in the shop?", actor: "work_order_triage",
    signals: [[/\b(in (the )?shop|out of service|work orders?|down for (service|maintenance|repairs?)|waiting on parts)\b/, 6], [/\b(trucks?|tractors?|units?)\b.*\b(down|repairs?|maintenance|shop)\b/, 5]],
    build: () => shopPlan },
  { id: "border", example: "Which border loads need a filing?", actor: "crossing_delays",
    signals: [[/\b(border|customs|crossings?|borderconnect)\b/, 2], [/\b(queue|filings?|drafts?|documents?|paperwork|readiness)\b/, 2], [/\b(e-?)?manifests?\b/, 6], [/\bborder (queue|loads?|status|desk|crossings?)\b/, 5]],
    build: (q) => borderPlan(loadOf(q) ? `L-${loadOf(q)}` : undefined) },
  { id: "lift", example: "Can repricing hit our revenue goal?", actor: "rate_index_monitor",
    signals: [[/\b(revenue|fleet|price|pricing|rate) (growth|lift|goal|uplift|increase|target|potential)\b/, 8], [/\b(revenue|fleet|sales|repric\w*)\b.*(10|15)\s?%/, 7], [/\b(repric\w*|premium)\b.*\b(goal|revenue|grow|lift|fleet)\b/, 7], [/\b(grow|growth|revenue|raise|increase|lift)\b.*\brepric/, 7]],
    build: () => liftPlan },
  { id: "spend", example: "What did we spend on fuel and tolls?", actor: "fuel_spend",
    signals: [[/\b(tolls?|prepass)\b/, 4], [/\b(fuel|wex|diesel)\b.*\b(spend|spent|spending|bill|expenses?)\b/, 9], [/\b(spend|spent|pay|paid|spending)\b.*\b(fuel|diesel|wex)\b/, 9]],
    build: () => spendPlan },
];

export const suggestions = intents.map((i) => i.example);
export const FALLBACK_TEXT = "I do not have a scripted answer for that in this prototype. Choose a question below to see what I can check.";
