import { runPlan } from "@/lib/agents/run";
import { getTool } from "@/lib/tools/registry";
import type { Role } from "@/lib/tools/types";
import { dayToDateStr } from "@/lib/time";

const range = { from: dayToDateStr(-7), to: dayToDateStr(-1) };
export const samples: Record<string, object> = {
  "samsara.getVehicleLocations": { units: ["4417"] },
  "samsara.getDriverSafetyScores": { hubId: "detroit" },
  "mcleod.getLoads": { unit: "4417" },
  "mcleod.getLaneSummary": range,
  "mcleod.getDriverAvailability": { fromWeek: 1, toWeek: 1 },
  "mcleod.getDemandForecast": { fromWeek: 1, toWeek: 1 },
  "mcleod.getCustomerScheduleChanges": { since: dayToDateStr(-14) },
  "pcmiler.getRouteMiles": { laneId: "detroit>charlotte" },
  "xpertfuel.getFuelPlanCompliance": {},
  "tmt.getWorkOrders": { outOfServiceOnly: true },
  "tmt.getTireHistory": { days: 365 },
  "dat.getMarketRates": { weeks: 4 },
  "wex.getFuelTransactions": range,
  "prepass.getTollActivity": range,
  "eia.getDieselPrice": { weeks: 4 },
  "fmcsa.getCarrierSnapshot": {},
  "contpaqi.getPayrollSummary": {},
  "borderconnect.getManifestStatus": { loadIds: ["L-20417"] },
  "onprem_sql.getCostLedger": range,
};

// The explorer never dispatches a write. Proposals are created by the workspaces.
export async function inspectSource(id: string, role: Role) {
  const tool = getTool(id);
  if (!tool || tool.access !== "read" || !samples[id]) throw new Error("No read sample for " + id);
  const { trace } = await runPlan({
    role,
    trigger: tool.label,
    actor: "user",
    plan: async ({ call }) => {
      const result = await call<Record<string, unknown>>(id, samples[id]);
      if (result.status === "denied")
        return {
          answer: result.message!,
          reasoning: "The gateway checked the selected role before reading any records.",
          denied: {
            asked: tool.label,
            reason: result.message!,
            whoCanApprove: "Only the CEO role can see department totals.",
          },
        };
      const fields = Object.entries(result.data ?? {}).map(([name, value]) => [
        name,
        Array.isArray(value)
          ? value.length + " records"
          : typeof value === "object"
            ? "See result preview"
            : String(value),
      ]);
      return {
        answer: result.message ?? "Sample read complete. Expand the result preview to inspect individual records.",
        reasoning: tool.description,
        table: { columns: ["Field", "Result"], rows: fields },
      };
    },
  });
  return trace;
}
