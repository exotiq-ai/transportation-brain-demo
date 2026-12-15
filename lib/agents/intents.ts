// The ten scripted intents. Each maps a question to a plan of real registry calls.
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
    build: (q) => (loadOf(q) ? manifestPlan(`L-${loadOf(q)}`) : null) },
  { id: "upgrades", example: "What changes when the McLeod and TMT upgrades land?", actor: "ai_ceo",
    signals: [[/upgrades?/, 5], [/\bjanuary\b/, 3], [/\bmcleod\b/, 2], [/\btmt\b/, 2], [/what changes/, 2]], build: () => upgradesPlan },
  { id: "fuel", example: "Any fuel card problems?", actor: "fuel_spend",
    signals: [[/fuel cards?/, 6], [/\bwex\b/, 5], [/\bfuel\b/, 3], [/\bfraud\b/, 4], [/\banomal/, 3], [/\bfills?\b/, 2]], build: () => fuelPlan },
  { id: "needs", example: "What do you need from me?", actor: "ai_ceo",
    signals: [[/need from me/, 6], [/\bapprov/, 3], [/\bdecisions?\b/, 4], [/waiting (on|for) me/, 5], [/what do you need/, 5], [/missing data/, 4]], build: () => needsPlan },
];

export const suggestions = intents.map((i) => i.example);
export const FALLBACK_TEXT = "I do not have a scripted answer for that in this prototype. Here is what I can show you:";
