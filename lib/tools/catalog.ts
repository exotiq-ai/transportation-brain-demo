// The tool catalog: one definition per tool. Every `mock` reads the seeded world.
// To connect a real system later, add a `live` function next to the `mock`.
// Descriptions name the kind of data, not vendor endpoints.
import { config } from "@/lib/config";
import { getWorld } from "@/lib/data/world";
import { DAY, HOUR, dateStrToDay, dayStart, dayToDateStr, weekOfDay } from "@/lib/time";
import type { FuelTxn, Load, WorkOrder } from "@/lib/types";
import type { Role, ToolDefinition } from "@/lib/tools/types";

const BOTH: Role[] = ["ceo", "vp_operations"];
const def = <I, O>(d: ToolDefinition<I, O>) => d;
const hubName = (id: string) => getWorld().hubs.find((h) => h.id === id)?.name ?? id;
const laneLabel = (laneId: string) => {
  const l = getWorld().lanes.find((x) => x.id === laneId);
  return l ? `${hubName(l.originHubId)} to ${l.destination}` : laneId;
};

// ---------- Output shapes ----------
export interface DateRange { from: string; to: string }
export interface VehiclePosition {
  unit: string; hubId: string; hub: string; status: string; location: string; speedMph: number; lastPingAt: string;
  driver: string; hoursRemaining: number; currentLoadId?: string;
}
export interface LoadRow extends Load {
  lane: string; originHubId: string; originHub: string; destination: string; crossBorder: boolean;
  customer: string; customerTier: "premium" | "standard"; unit: string; revenue: number;
}
export interface LaneSummaryRow {
  laneId: string; lane: string; originHubId: string; originHub: string; destination: string; crossBorder: boolean;
  week?: number; loads: number; loadedMiles: number; emptyMiles: number; revenue: number; delivered: number; onTime: number;
  contractRatePerMile: number; practicalMiles: number;
}
export interface AvailabilityRow {
  hubId: string; hub: string; weekOffset: number; weekStart: string; rostered: number; timeOff: number; hosLimited: number;
  trucksInShop: number; loadsPerDriver: number; capacityLoads: number;
}
export interface DemandRow { hubId: string; hub: string; weekOffset: number; weekStart: string; demandLoads: number }
export interface ScheduleChangeRow { customer: string; lanes: string[]; laneIds: string[]; oldPickupDay: string; newPickupDay: string; effective: string; note: string }
export interface MarketRateRow { laneId: string; lane: string; marketRatePerMile: number; history: number[] }
export interface FuelFlag { cardId: string; unit: string; minutesApart: number; locations: string[]; txnIds: string[]; at: string[]; gallons: number[]; reason: string }
export interface FuelResult {
  summary: { transactions: number; gallons: number; spend: number; avgPricePerGallon: number };
  transactions: FuelTxn[]; flags: FuelFlag[];
}
export interface CostRow { date: string; day: number; miles: number; fuel: number; driverPay: number; maintenance: number; tolls: number; other: number }
export interface DieselRow { week: number; weekEnding: string; national: number; midwest: number; lowerAtlantic: number }
export interface ManifestRow { loadId: string; status: "accepted" | "draft_ready" | "not_started"; crossing: string; updatedAt: string; lane: string; unit: string; customer: string }

const toLoadRow = (l: Load): LoadRow => {
  const w = getWorld();
  const lane = w.lanes.find((x) => x.id === l.laneId)!;
  const c = w.customers.find((x) => x.id === l.customerId)!;
  return {
    ...l, lane: laneLabel(l.laneId), originHubId: lane.originHubId, originHub: hubName(lane.originHubId), destination: lane.destination,
    crossBorder: lane.crossBorder, customer: c.name, customerTier: c.tier, unit: l.truckId.replace("T-", ""), revenue: Math.round(l.loadedMiles * lane.contractRatePerMile),
  };
};
const daysOf = (r: DateRange) => ({ fromDay: dateStrToDay(r.from), toDay: dateStrToDay(r.to) });

export const catalog = [
  def<{ units?: string[]; at?: string }, { asOf: string; vehicles: VehiclePosition[] }>({
    id: "samsara.getVehicleLocations", system: "samsara", label: "Read truck locations",
    description: "Simulated telematics data: each unit's last known city and state, speed, last ping, driver, and hours remaining.",
    access: "read", sensitivity: "normal", allowedRoles: BOTH, requiresApproval: false,
    mock: async (input, ctx) => {
      const w = getWorld();
      const at = input.at ? new Date(input.at) : ctx.now;
      const historical = !!input.at && Math.abs(at.getTime() - ctx.now.getTime()) > HOUR;
      const vehicles = w.trucks.filter((t) => !input.units || input.units.includes(t.unit)).map((t): VehiclePosition => {
        const d = w.drivers.find((x) => x.id === t.driverId)!;
        // For a past time, the one unit with a storyline history reports where it was then.
        const pastLocation = historical && t.unit === w.story.anomalyUnit ? w.story.anomalyLocation : undefined;
        return {
          unit: t.unit, hubId: t.hubId, hub: hubName(t.hubId), status: t.status, location: pastLocation ?? t.location,
          speedMph: pastLocation ? 0 : t.speedMph, lastPingAt: historical ? at.toISOString() : t.lastPingAt, driver: d.name, hoursRemaining: d.hoursRemaining, currentLoadId: historical ? undefined : t.currentLoadId,
        };
      });
      return { asOf: at.toISOString(), vehicles };
    },
  }),
  def<{ hubId?: string }, { drivers: { driverId: string; unit?: string; driver: string; hub: string; score: number; harshEvents: number; idlePct: number }[] }>({
    id: "samsara.getDriverSafetyScores", system: "samsara", label: "Read driver safety scores",
    description: "Simulated driver behavior data: safety score, harsh events, and idle percent per driver.",
    access: "read", sensitivity: "normal", allowedRoles: BOTH, requiresApproval: false,
    mock: async (input) => ({
      drivers: getWorld().drivers.filter((d) => !input.hubId || d.hubId === input.hubId).map((d, i) => ({
        driverId: d.id, unit: getWorld().trucks.find((t) => t.driverId === d.id)?.unit,
        driver: d.name, hub: hubName(d.hubId), score: d.safetyScore, harshEvents: Math.max(0, Math.round((100 - d.safetyScore) / 6)), idlePct: 8 + ((i * 7) % 14),
      })),
    }),
  }),
  def<Partial<DateRange> & { status?: Load["status"]; hubId?: string; laneIds?: string[]; loadId?: string; unit?: string }, { loads: LoadRow[] }>({
    id: "mcleod.getLoads", system: "mcleod", label: "Read loads",
    description: "Simulated dispatch data: loads by date range, lane, and status, with miles and on-time result.",
    access: "read", sensitivity: "normal", allowedRoles: BOTH, requiresApproval: false,
    mock: async (input) => {
      const w = getWorld();
      let pool: Load[];
      if (input.status === "in_transit") pool = w.activeLoads;
      else if (input.status === "planned") pool = w.plannedLoads;
      else if (input.unit) pool = w.activeLoads;
      else if (input.loadId) pool = [...w.activeLoads, ...w.plannedLoads];
      else {
        const { fromDay, toDay } = daysOf({ from: input.from ?? dayToDateStr(-7), to: input.to ?? dayToDateStr(-1) });
        pool = [];
        for (let d = fromDay; d <= toDay; d++) pool.push(...(w.loadsByDay.get(d) ?? []));
      }
      const laneHub = new Map(w.lanes.map((l) => [l.id, l.originHubId]));
      const rows = pool.filter((l) =>
        (!input.loadId || l.id === input.loadId) && (!input.unit || l.truckId === `T-${input.unit}`) &&
        (!input.hubId || laneHub.get(l.laneId) === input.hubId) && (!input.laneIds || input.laneIds.includes(l.laneId)));
      return { loads: rows.map(toLoadRow) };
    },
  }),
  def<DateRange & { bucket?: "week" }, { rows: LaneSummaryRow[] }>({
    id: "mcleod.getLaneSummary", system: "mcleod", label: "Read lane summary",
    description: "Simulated lane totals: loads, loaded miles, empty miles, revenue, and on-time counts per lane, optionally by week.",
    access: "read", sensitivity: "normal", allowedRoles: BOTH, requiresApproval: false,
    mock: async (input) => {
      const w = getWorld();
      const { fromDay, toDay } = daysOf(input);
      const out = new Map<string, LaneSummaryRow>();
      const lanes = new Map(w.lanes.map((l) => [l.id, l]));
      for (let d = fromDay; d <= toDay; d++) {
        const week = weekOfDay(d);
        for (const l of w.loadsByDay.get(d) ?? []) {
          const key = input.bucket === "week" ? `${l.laneId}|${week}` : l.laneId;
          let row = out.get(key);
          if (!row) {
            const lane = lanes.get(l.laneId)!;
            row = {
              laneId: lane.id, lane: laneLabel(lane.id), originHubId: lane.originHubId, originHub: hubName(lane.originHubId), destination: lane.destination,
              crossBorder: lane.crossBorder, week: input.bucket === "week" ? week : undefined, loads: 0, loadedMiles: 0, emptyMiles: 0, revenue: 0,
              delivered: 0, onTime: 0, contractRatePerMile: lane.contractRatePerMile, practicalMiles: lane.practicalMiles,
            };
            out.set(key, row);
          }
          row.loads++; row.delivered++; row.loadedMiles += l.loadedMiles; row.emptyMiles += l.emptyMiles;
          row.revenue += l.loadedMiles * row.contractRatePerMile; if (l.onTime) row.onTime++;
        }
      }
      return { rows: [...out.values()] };
    },
  }),
  def<{ fromWeek: number; toWeek: number }, { weeks: AvailabilityRow[] }>({
    id: "mcleod.getDriverAvailability", system: "mcleod", label: "Read driver availability",
    description: "Simulated capacity data: drivers rostered, on time off, limited by hours of service, and trucks in the shop, by hub and week.",
    access: "read", sensitivity: "normal", allowedRoles: BOTH, requiresApproval: false,
    mock: async (input) => ({
      weeks: getWorld().capacity.filter((c) => c.weekOffset >= input.fromWeek && c.weekOffset <= input.toWeek).map((c) => ({
        hubId: c.hubId, hub: hubName(c.hubId), weekOffset: c.weekOffset, weekStart: dayToDateStr(c.weekStartDay), rostered: c.rostered, timeOff: c.timeOff,
        hosLimited: c.hosLimited, trucksInShop: c.trucksInShop, loadsPerDriver: c.loadsPerDriver, capacityLoads: c.capacityLoads,
      })),
    }),
  }),
  def<{ fromWeek: number; toWeek: number }, { weeks: DemandRow[] }>({
    id: "mcleod.getDemandForecast", system: "mcleod", label: "Read demand forecast",
    description: "Simulated demand data: contracted loads by hub and week.",
    access: "read", sensitivity: "normal", allowedRoles: BOTH, requiresApproval: false,
    mock: async (input) => ({
      weeks: getWorld().capacity.filter((c) => c.weekOffset >= input.fromWeek && c.weekOffset <= input.toWeek).map((c) => ({
        hubId: c.hubId, hub: hubName(c.hubId), weekOffset: c.weekOffset, weekStart: dayToDateStr(c.weekStartDay), demandLoads: c.demandLoads,
      })),
    }),
  }),
  def<{ since: string }, { changes: ScheduleChangeRow[] }>({
    id: "mcleod.getCustomerScheduleChanges", system: "mcleod", label: "Read customer schedule changes",
    description: "Simulated customer records: recent changes to a customer's pickup days and the lanes they touch.",
    access: "read", sensitivity: "normal", allowedRoles: BOTH, requiresApproval: false,
    mock: async (input) => ({
      changes: getWorld().scheduleChanges.filter((c) => c.effectiveDay >= dateStrToDay(input.since)).map((c) => ({
        customer: c.customer, laneIds: c.laneIds, lanes: c.laneIds.map(laneLabel), oldPickupDay: c.oldPickupDay, newPickupDay: c.newPickupDay,
        effective: dayToDateStr(c.effectiveDay), note: c.note,
      })),
    }),
  }),
  def<{ laneId: string }, { laneId: string; origin: string; destination: string; practicalMiles: number }>({
    id: "pcmiler.getRouteMiles", system: "pcmiler", label: "Read route miles",
    description: "Simulated mileage data: practical miles between two points. Reached through the TMS.",
    access: "read", sensitivity: "normal", allowedRoles: BOTH, requiresApproval: false,
    mock: async (input) => {
      const l = getWorld().lanes.find((x) => x.id === input.laneId);
      return { laneId: input.laneId, origin: l ? hubName(l.originHubId) : "", destination: l?.destination ?? "", practicalMiles: l?.practicalMiles ?? 0 };
    },
  }),
  def<{ hubId?: string }, { fleetPct: number; drivers: { unit?: string; driver: string; hub: string; compliancePct: number }[] }>({
    id: "xpertfuel.getFuelPlanCompliance", system: "xpertfuel", label: "Read fuel plan compliance",
    description: "Simulated fuel plan data: how often each driver fuels where the plan says to. Synced to the on-prem database by a scheduled process.",
    access: "read", sensitivity: "normal", allowedRoles: BOTH, requiresApproval: false,
    mock: async (input) => {
      const drivers = getWorld().drivers.filter((d) => !input.hubId || d.hubId === input.hubId).map((d, i) => ({ unit: getWorld().trucks.find(t => t.driverId === d.id)?.unit, driver: d.name, hub: hubName(d.hubId), compliancePct: 78 + ((i * 13) % 22) }));
      return { fleetPct: Math.round((drivers.reduce((a, d) => a + d.compliancePct, 0) / Math.max(1, drivers.length)) * 10) / 10, drivers };
    },
  }),
  def<{ hubId?: string; outOfServiceOnly?: boolean }, { workOrders: WorkOrder[]; outOfServiceUnits: number; openCount: number; estCost: number }>({
    id: "tmt.getWorkOrders", system: "tmt", label: "Read work orders",
    description: "Simulated maintenance data: open work orders and units out of service, with expected return dates.",
    access: "read", sensitivity: "normal", allowedRoles: BOTH, requiresApproval: false,
    mock: async (input) => {
      const rows = getWorld().workOrders.filter((w) => (!input.hubId || w.hubId === input.hubId) && (!input.outOfServiceOnly || w.outOfService));
      return { workOrders: rows, outOfServiceUnits: rows.filter((w) => w.outOfService).length, openCount: rows.length, estCost: rows.reduce((a, w) => a + w.estCost, 0) };
    },
  }),
  def<{ days?: number }, { requestedDays: number; availableDays: number; installs: number; programShare: number; avgCost: number; records: ReturnType<typeof getWorld>["tires"] }>({
    id: "tmt.getTireHistory", system: "tmt", label: "Read tire history",
    description: "Simulated tire records: installs, source, cost, and tread. Limited to 90 days until the January upgrade.",
    access: "read", sensitivity: "normal", allowedRoles: BOTH, requiresApproval: false,
    mock: async (input) => {
      const t = getWorld().tires;
      return {
        requestedDays: input.days ?? 365, availableDays: 90, installs: t.length, programShare: Math.round((t.filter((x) => x.source === "Sourcing program").length / t.length) * 100),
        avgCost: Math.round(t.reduce((a, x) => a + x.cost, 0) / t.length), records: t,
      };
    },
  }),
  def<{ laneIds?: string[]; weeks?: number }, { rates: MarketRateRow[] }>({
    id: "dat.getMarketRates", system: "dat", label: "Read market rates",
    description: "Simulated freight market benchmarks: market rate per mile by lane, with recent weekly history.",
    access: "read", sensitivity: "normal", allowedRoles: BOTH, requiresApproval: false,
    mock: async (input) => {
      const w = getWorld();
      return {
        rates: w.lanes.filter((l) => !input.laneIds || input.laneIds.includes(l.id)).map((l) => ({
          laneId: l.id, lane: laneLabel(l.id), marketRatePerMile: l.marketRatePerMile,
          history: Array.from({ length: input.weeks ?? 12 }, (_, k) => w.marketRate(l.id, k)),
        })),
      };
    },
  }),
  def<DateRange & { cardId?: string }, FuelResult>({
    id: "wex.getFuelTransactions", system: "wex", label: "Read fuel card transactions",
    description: "Simulated fuel card data: purchases by card with gallons, price, place, and time. Flags fills that are close in time but far apart in place.",
    access: "read", sensitivity: "normal", allowedRoles: BOTH, requiresApproval: false,
    mock: async (input) => {
      const { fromDay, toDay } = daysOf(input);
      const tx = getWorld().fuelTxns.filter((t) => {
        const ms = new Date(t.at).getTime();
        return ms >= dayStart(fromDay) && ms < dayStart(toDay) + DAY && (!input.cardId || t.cardId === input.cardId);
      });
      const gallons = tx.reduce((a, t) => a + t.gallons, 0);
      const spend = tx.reduce((a, t) => a + t.gallons * t.pricePerGallon, 0);
      // Same card, under an hour apart, different places.
      const flags: FuelFlag[] = [];
      const byCard = new Map<string, FuelTxn[]>();
      for (const t of tx) byCard.set(t.cardId, [...(byCard.get(t.cardId) ?? []), t]);
      for (const [cardId, list] of byCard) {
        for (let i = 1; i < list.length; i++) {
          const mins = (new Date(list[i].at).getTime() - new Date(list[i - 1].at).getTime()) / 60_000;
          if (mins > 0 && mins < 60 && list[i].location !== list[i - 1].location) {
            flags.push({
              cardId, unit: list[i].unit, minutesApart: Math.round(mins), locations: [list[i - 1].location, list[i].location], txnIds: [list[i - 1].id, list[i].id],
              at: [list[i - 1].at, list[i].at], gallons: [list[i - 1].gallons, list[i].gallons], reason: "Two fills on one card, close in time, in different places.",
            });
          }
        }
      }
      return { summary: { transactions: tx.length, gallons: Math.round(gallons), spend: Math.round(spend), avgPricePerGallon: gallons ? Math.round((spend / gallons) * 1000) / 1000 : 0 }, transactions: tx, flags };
    },
  }),
  def<DateRange, { totalTolls: number; units: { unit: string; tolls: number; bypasses: number }[] }>({
    id: "prepass.getTollActivity", system: "prepass", label: "Read toll activity",
    description: "Simulated toll and weigh-station data: tolls and bypasses by unit.",
    access: "read", sensitivity: "normal", allowedRoles: BOTH, requiresApproval: false,
    mock: async (input) => {
      const w = getWorld();
      const { fromDay, toDay } = daysOf(input);
      const total = w.costDays.filter((c) => c.day >= fromDay && c.day <= toDay).reduce((a, c) => a + c.tolls, 0);
      const active = w.trucks.filter((t) => t.status !== "in_shop");
      const weights = active.map((_, i) => 0.6 + ((i * 17) % 9) / 10);
      const wSum = weights.reduce((a, b) => a + b, 0);
      return { totalTolls: Math.round(total), units: active.map((t, i) => ({ unit: t.unit, tolls: Math.round((total * weights[i]) / wSum), bypasses: 3 + ((i * 5) % 11) })) };
    },
  }),
  def<{ weeks?: number }, { weeks: DieselRow[] }>({
    id: "eia.getDieselPrice", system: "eia", label: "Read diesel price benchmark",
    description: "Simulated public benchmark: weekly diesel price per gallon by region.",
    access: "read", sensitivity: "normal", allowedRoles: BOTH, requiresApproval: false,
    mock: async (input) => ({
      weeks: getWorld().diesel.slice(0, input.weeks ?? 12).map((d) => ({ week: d.week, weekEnding: dayToDateStr(d.weekEndingDay), national: d.national, midwest: d.midwest, lowerAtlantic: d.lowerAtlantic })),
    }),
  }),
  def<Record<string, never>, { inspections24mo: number; vehicleOutOfServicePct: number; driverOutOfServicePct: number; crashes24mo: number; note: string }>({
    id: "fmcsa.getCarrierSnapshot", system: "fmcsa", label: "Read carrier safety snapshot",
    description: "Simulated public safety data: inspection and safety summary for the carrier.",
    access: "read", sensitivity: "normal", allowedRoles: BOTH, requiresApproval: false,
    mock: async () => ({ inspections24mo: 612, vehicleOutOfServicePct: 14.2, driverOutOfServicePct: 2.1, crashes24mo: 9, note: "Simulated values. Not this carrier's public record." }),
  }),
  def<{ period?: string }, { period: string; departments: { department: string; headcount: number; total: number }[]; note: string }>({
    id: "contpaqi.getPayrollSummary", system: "contpaqi", label: "Read payroll summary",
    description: "Simulated payroll data: totals by department for one pay period. Never per person.",
    access: "read", sensitivity: "restricted", allowedRoles: ["ceo"], requiresApproval: false,
    deniedReason: "Payroll is restricted. Your role does not include payroll, even as department totals. The CEO role can see department totals. Nobody sees individual pay through this system.",
    mock: async () => {
      const drivers = config.fleet.drivers;
      return {
        period: `${dayToDateStr(-19)} to ${dayToDateStr(-6)}`,
        departments: [
          { department: "Drivers", headcount: drivers, total: Math.round(drivers * 2890) },
          { department: "Operations and dispatch", headcount: 38, total: 38 * 2510 },
          { department: "Maintenance", headcount: 31, total: 31 * 2440 },
          { department: "Administration", headcount: 22, total: 22 * 2760 },
        ],
        note: "Department totals only. Individual pay is never returned.",
      };
    },
  }),
  def<{ loadIds?: string[] }, { manifests: ManifestRow[] }>({
    id: "borderconnect.getManifestStatus", system: "borderconnect", label: "Read eManifest status",
    description: "Simulated customs data: eManifest status by cross-border load. Read only.",
    access: "read", sensitivity: "restricted", allowedRoles: BOTH, requiresApproval: false,
    mock: async (input) => {
      const w = getWorld();
      return {
        manifests: w.manifests.filter((m) => !input.loadIds || input.loadIds.includes(m.loadId)).map((m) => {
          const row = toLoadRow(w.activeLoads.find((l) => l.id === m.loadId)!);
          return { ...m, lane: row.lane, unit: row.unit, customer: row.customer };
        }),
      };
    },
  }),
  def<{ loadId: string; crossing?: string }, { submitted: false }>({
    id: "borderconnect.submitManifest", system: "borderconnect", label: "Submit eManifest",
    description: "Simulated customs filing. Never runs. Every call is queued for a person to approve.",
    access: "write", sensitivity: "restricted", allowedRoles: BOTH, requiresApproval: true,
    summarize: (i) => ({ title: `File the eManifest for load ${i.loadId}`, change: `Would file a customs eManifest for load ${i.loadId}${i.crossing ? ` at ${i.crossing}` : ""}. This sensitive action requires a human review.` }),
    mock: async () => ({ submitted: false }),
  }),
  def<{ changes: { laneId: string; lane: string; currentRate: number; proposedRate: number }[] }, { applied: false }>({
    id: "mcleod.proposeRateChange", system: "mcleod", label: "Propose rate change",
    description: "Simulated pricing change. Never runs. Every call is queued for a person to approve.",
    access: "write", sensitivity: "normal", allowedRoles: BOTH, requiresApproval: true,
    summarize: (i) => ({
      title: `Raise the rate on ${i.changes.length} underpriced lane${i.changes.length === 1 ? "" : "s"}`,
      change: i.changes.map((c) => `${c.lane}: $${c.currentRate.toFixed(2)} to $${c.proposedRate.toFixed(2)} per mile`).join(". ") + ".",
    }),
    mock: async () => ({ applied: false }),
  }),
  def<{ weekStart: string; recipient: string; sources: { hub: string; loads: number }[]; returnUnits?: string[] }, { applied: false }>({
    id: "mcleod.proposeCapacityTransfer", system: "mcleod", label: "Propose dispatch capacity plan",
    description: "Simulated weekly dispatch proposal. Requires human review and never changes a shop release date.",
    access: "write", sensitivity: "normal", allowedRoles: BOTH, requiresApproval: true,
    summarize: ({ weekStart, recipient, sources, returnUnits }) => ({
      title: `Adjust capacity for ${recipient}`,
      change: [
        `Week of ${weekStart} · ${recipient}.`,
        sources.length && `Transfer dispatch slots from ${sources.map((s) => `${s.hub} (${s.loads} loads)`).join(", ")}.`,
        returnUnits?.length && `Count units ${returnUnits.join(", ")} only if the shop confirms early release.`,
      ].filter(Boolean).join(" "),
    }),
    mock: async () => ({ applied: false }),
  }),
  def<{ unit: string; loadId: string; eta: string; note: string }, { applied: false }>({
    id: "mcleod.requestCheckIn", system: "mcleod", label: "Draft dispatch check-in",
    description: "Simulated request for dispatch to verify a delivery window. Requires review. Never contacts a driver or customer.",
    access: "write", sensitivity: "normal", allowedRoles: BOTH, requiresApproval: true,
    summarize: (i) => ({
      title: `Verify ETA on ${i.loadId} · unit ${i.unit}`,
      change: `Dispatch would review the ${i.eta} ETA. ${i.note}`,
    }),
    mock: async () => ({ applied: false }),
  }),
  def<{ loadIds: string[]; plan: string }, { applied: false }>({
    id: "mcleod.reassignLoad", system: "mcleod", label: "Reassign load",
    description: "Simulated dispatch change. Never runs. Every call is queued for a person to approve.",
    access: "write", sensitivity: "normal", allowedRoles: BOTH, requiresApproval: true,
    summarize: (i) => ({ title: `Reassign ${i.loadIds.length} Thursday load${i.loadIds.length === 1 ? "" : "s"}`, change: `${i.plan} Loads: ${i.loadIds.join(", ")}.` }),
    mock: async () => ({ applied: false }),
  }),
  def<DateRange, { rows: CostRow[] }>({
    id: "onprem_sql.getCostLedger", system: "onprem_sql", label: "Read cost ledger",
    description: "Simulated finance tables in the on-premises database: operating cost by day and category, with miles run.",
    access: "read", sensitivity: "normal", allowedRoles: BOTH, requiresApproval: false,
    mock: async (input) => {
      const { fromDay, toDay } = daysOf(input);
      return { rows: getWorld().costDays.filter((c) => c.day >= fromDay && c.day <= toDay).map((c) => ({ ...c, date: dayToDateStr(c.day) })) };
    },
  }),
];
