import { config } from "@/lib/config";
import { pct } from "@/lib/format";
import { kpiStatus } from "@/lib/kpi";
import type { Dashboard } from "@/lib/selectors";
import type { Lens, Reading } from "@/lib/kpi/fleet";

export const lenses = {
  dispatch: "Dispatch",
  deadhead: "Deadhead",
  workforce: "Workforce 105",
  service: "On-time",
};

export function mapReadings(lens: Lens, d?: Dashboard) {
  const readings = new Map<string, Reading>();
  if (!d || lens === "dispatch") return readings;
  for (const h of d.deadhead.hubs) {
    const capacity = d.workforce.points.find((p) => p.weekOffset === 1 && p.hubId === h.hubId);
    const value = lens === "workforce" ? capacity?.pct : lens === "service" ? h.onTime : h.deadhead;
    if (value == null) continue;
    const status = kpiStatus(lens === "workforce" ? "workforce105" : lens === "service" ? "onTime" : "deadhead", value);
    const color = { on_target: "#3eeac3", watch: "#ffbf51", off_target: "#ff7561" }[status];
    readings.set(h.hubId, {
      value: pct(value),
      color,
      weight: status === "off_target" ? 3 : status === "watch" ? 2 : 1,
    });
  }
  return readings;
}

export const legend = {
  dispatch: "",
  deadhead: "Empty miles · 7 days · Target " + pct(config.kpis.deadhead.target),
  workforce: "Next week · Target " + pct(config.kpis.workforce105.target, 0),
  service: "On-time · 7 days · Target " + pct(config.kpis.onTime.target),
};
