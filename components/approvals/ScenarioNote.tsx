import { Info } from "lucide-react";
import type { Scenario } from "./scenarios";

/** Keep the limitation beside the figures, including when a sheet covers the workspace. */
export function ScenarioNote({ scenario }: { scenario: Scenario }) {
  return (
    <div role="note" className="flex items-start gap-2 rounded-lg bg-sim-soft px-3 py-2 text-[13px] leading-snug text-sim">
      <Info aria-hidden size={15} className="mt-0.5 shrink-0" />
      <p><strong className="font-semibold">Scenario only.</strong> {scenario.explanation} {scenario.outcome}</p>
    </div>
  );
}
