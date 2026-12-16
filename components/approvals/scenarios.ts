import type { Approval } from "@/lib/types";

// These limitations apply to the workflow, even if its input trace is unavailable.
export const scenarios = {
  pricing: {
    label: "DAT · Sample rates",
    explanation: "DAT is outside the production group. The model uses sample rates.",
    outcome: "No contract rates change.",
  },
  filing: {
    label: "BorderConnect unconfirmed",
    explanation: "The BorderConnect integration is unconfirmed. Filing statuses are examples.",
    outcome: "No manifest is filed.",
  },
};

export type Scenario = (typeof scenarios)[keyof typeof scenarios];

export function scenarioFor(a: Approval): Scenario | undefined {
  if (a.toolId === "mcleod.proposeRateChange") return scenarios.pricing;
  if (a.toolId === "borderconnect.submitManifest") return scenarios.filing;
}
