// Seeded in-memory world. Deterministic: same seed, same data, every load.
// Nothing here is real. UI code must never import this file. Tools read it.
import seedrandom from "seedrandom";
import { interpolate, nearby, returnTrip, trackFor } from "@/lib/geo/routes";
import { annualizedLinehaul } from "@/lib/kpi/linehaul";
import { config } from "@/lib/config";
import { storyline } from "@/lib/data/storyline";
import { DAY, HOUR, DEMO_NOW, dayOfWeek, dayStart, iso, monthToDate, weekOfDay, calendarWeekStartDay } from "@/lib/time";
import type { Customer, Driver, FuelTxn, Hub, Lane, Load, Truck, WorkOrder } from "@/lib/types";

export interface CapacityWeek {
  hubId: string; weekOffset: number; weekStartDay: number;
  rostered: number; timeOff: number; hosLimited: number; trucksInShop: number;
  loadsPerDriver: number; capacityLoads: number; demandLoads: number;
}
export interface DieselWeek { week: number; weekEndingDay: number; national: number; midwest: number; lowerAtlantic: number }
export interface CostDay { day: number; miles: number; fuel: number; driverPay: number; maintenance: number; tolls: number; other: number }
export interface ScheduleChange { customerId: string; customer: string; laneIds: string[]; oldPickupDay: string; newPickupDay: string; effectiveDay: number; note: string }
export interface Manifest { loadId: string; status: "accepted" | "draft_ready" | "not_started"; crossing: string; updatedAt: string }
export interface TireRecord { unit: string; position: string; installedAt: string; source: "Sourcing program" | "Domestic"; cost: number; tread32nds: number }

export interface World {
  hubs: Hub[]; customers: Customer[]; lanes: Lane[]; drivers: Driver[]; trucks: Truck[];
  loads: Load[]; loadsByDay: Map<number, Load[]>; activeLoads: Load[]; plannedLoads: Load[];
  fuelTxns: FuelTxn[]; workOrders: WorkOrder[]; capacity: CapacityWeek[]; diesel: DieselWeek[];
  costDays: CostDay[]; scheduleChanges: ScheduleChange[]; manifests: Manifest[]; tires: TireRecord[];
  marketRate: (laneId: string, week: number) => number;
  story: {
    detroitLaneIds: string[]; underpricedLaneIds: string[]; anomalyCardId: string; anomalyUnit: string; anomalyLocation: string;
    seededManifestLoadId: string; reassignLoadIds: string[];
  };
}

const HISTORY_DAYS = 84;
const FIRST = ["Marco", "Luis", "Dana", "Terry", "Andre", "Jorge", "Kim", "Pat", "Sam", "Rosa", "Hector", "Lee", "Chris", "Maria", "Tony", "Nina", "Omar", "Gabe", "Ruth", "Ivan", "Joel", "Carla", "Ray", "Ana", "Dale", "Eli", "Marta", "Wes", "Tina", "Raul", "Jo", "Vic", "Lena", "Hugo", "Cal", "Ines", "Abel", "Faye", "Noel", "Rene"];
const CUSTOMERS: [string, "premium" | "standard"][] = [
  ["Northfield Appliance Co.", "premium"], ["Great Lakes Auto Components", "premium"], ["Carolina Home Products", "premium"],
  ["Motor Valley Stampings", "premium"], ["Fairhaven Medical Supply", "premium"], ["Tri-County Retail Distribution", "premium"],
  ["Frontera Assembly Partners", "premium"], ["Midvale Packaging Group", "standard"], ["Elmwood Pantry Foods", "standard"],
  ["Summit Ridge Building Supply", "standard"], ["Blue Harbor Beverage", "standard"], ["Ironwood Machine Works", "standard"],
  ["Prairie State Paper", "standard"], ["Lakeshore Molded Plastics", "standard"], ["Queen City Fixtures", "standard"],
  ["Buckeye Farm and Garden", "standard"],
];
const WAYPOINTS: Record<string, string[]> = {
  detroit: ["Toledo, OH", "Findlay, OH", "Monroe, MI", "Ann Arbor, MI"],
  charlotte: ["Statesville, NC", "Wytheville, VA", "Charleston, WV", "Greensboro, NC"],
  columbus: ["Dayton, OH", "Mansfield, OH", "Zanesville, OH", "Springfield, OH"],
  cincinnati: ["Florence, KY", "Lexington, KY", "Dayton, OH", "Batesville, IN"],
  indiana: ["Lafayette, IN", "Greenfield, IN", "Richmond, IN", "Fort Wayne, IN"],
  darien: ["Joliet, IL", "Gary, IN", "Merrillville, IN", "Kankakee, IL"],
  _south: ["Memphis, TN", "Little Rock, AR", "Texarkana, TX", "Nashville, TN", "Louisville, KY"],
};
const DOW_WEIGHT = [0.3, 1, 1, 1, 1, 1, 0.5]; // Sun..Sat
const DOW_TOTAL = DOW_WEIGHT.reduce((a, b) => a + b, 0);

function haversineMiles(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 3959 * 2 * Math.asin(Math.sqrt(h));
}
let cached: World | null = null;
export function getWorld(): World {
  if (!cached) cached = build();
  return cached;
}

function build(): World {
  const rng = seedrandom(config.seed);
  const rnd = () => rng();
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rnd() * arr.length)];
  const between = (a: number, b: number) => a + rnd() * (b - a);
  const s = storyline;

  const hubs: Hub[] = config.hubs.map((h) => ({ id: h.id, name: h.name, state: h.state }));
  const hubName = (id: string) => hubs.find((h) => h.id === id)?.name ?? id;
  const customers: Customer[] = CUSTOMERS.map(([name, tier], i) => ({ id: `C-${100 + i}`, name, tier }));
  const custByName = (n: string) => customers.find((c) => c.name === n)!;

  // ---- Lanes ----
  const lanes: Lane[] = [];
  const laneCustomers = new Map<string, string[]>();
  const laneWeekly = new Map<string, number>();
  const lanePhase = new Map<string, number>();
  const laneBaseMarket = new Map<string, number>();
  const underSpec = new Map(s.underpriced.lanes.map(([o, d, idx]) => [`${o}>${d}`, idx]));
  const premium = customers.filter((c) => c.tier === "premium" && c.name !== "Frontera Assembly Partners");
  const standard = customers.filter((c) => c.tier === "standard");
  for (const o of config.hubs) {
    const dests = [
      ...config.hubs.filter((h) => h.id !== o.id).map((h) => ({ id: h.id, name: h.name, cross: false, miles: Math.round(haversineMiles(o, h) * 1.18) })),
      ...config.crossings.filter(c => config.gatewayLanes[o.id].includes(c.id)).map((c) => ({
        id: c.id, name: c.name, cross: true, miles: Math.round(haversineMiles(o, c) * 1.15),
      })),
    ];
    for (const d of dests) {
      const id = `${o.id}>${d.id}`;
      const contract = d.cross ? between(2.28, 2.53) : Math.max(2.35, 3.05 - d.miles / 1400 + between(-0.08, 0.08));
      const storyIdx = underSpec.get(id);
      const index = storyIdx ?? between(95, 105);
      const phase = between(0, 6.28);
      const wobble0 = 1 + 0.008 * Math.sin(phase);
      const marketNow = contract / (index / 100);
      lanePhase.set(id, phase);
      laneBaseMarket.set(id, marketNow / wobble0);
      laneWeekly.set(id, d.cross ? (d.id === "mx_a" ? int(10, 13) : int(4, 7)) : storyIdx ? int(53, 60) : int(34, 58));
      laneCustomers.set(id, d.cross
        ? [custByName("Frontera Assembly Partners").id, pick(standard).id, pick(premium).id]
        : storyIdx ? [pick(premium).id, pick(premium).id] : [pick(premium).id, pick(standard).id, pick(standard).id]);
      lanes.push({
        id, originHubId: o.id, destination: d.name, destinationId: d.id, crossBorder: d.cross, practicalMiles: d.miles,
        contractRatePerMile: Math.round(contract * 100) / 100, marketRatePerMile: 0,
      });
    }
  }
  const marketRate = (laneId: string, week: number) =>
    (laneBaseMarket.get(laneId) ?? 0) * (1 + 0.008 * Math.sin((lanePhase.get(laneId) ?? 0) + week * 0.9));
  for (const l of lanes) {
    // Keep the rounded contract rate and the story index consistent.
    const idx = underSpec.get(l.id);
    if (idx) laneBaseMarket.set(l.id, l.contractRatePerMile / (idx / 100) / (1 + 0.008 * Math.sin(lanePhase.get(l.id)!)));
    l.marketRatePerMile = marketRate(l.id, 0);
  }
  const laneById = new Map(lanes.map((l) => [l.id, l]));
  const detroitLaneIds = s.deadhead.laneDestinations.map((d) => `${s.deadhead.hubId}>${d}`).filter((id) => laneById.has(id));
  const underpricedLaneIds = s.underpriced.lanes.map(([o, d]) => `${o}>${d}`).filter((id) => laneById.has(id));
  // The truck-4417 lane carries its story customer.
  const truckLaneId = `${s.truck.hubId}>${s.truck.destination}`;
  if (laneCustomers.has(truckLaneId)) laneCustomers.get(truckLaneId)![0] = custByName(s.truck.customer).id;

  // ---- Drivers and trucks ----
  const alloc = (total: number) => {
    const counts = config.hubs.map((h) => Math.floor(total * h.share));
    let left = total - counts.reduce((a, b) => a + b, 0);
    for (let i = 0; left > 0; i = (i + 1) % counts.length, left--) counts[i]++;
    return counts;
  };
  const driverCounts = alloc(config.fleet.drivers);
  const truckCounts = alloc(config.fleet.trucks);
  const drivers: Driver[] = [];
  config.hubs.forEach((h, hi) => {
    for (let i = 0; i < driverCounts[hi]; i++) {
      drivers.push({
        id: `D-${1000 + drivers.length}`, name: `${pick(FIRST)} ${String.fromCharCode(65 + int(0, 25))}.`,
        hubId: h.id, hoursRemaining: Math.round(between(2, 11) * 10) / 10, safetyScore: int(71, 99),
      });
    }
  });
  // Unit numbers 4100.. ; shuffle which hub each unit belongs to, then pin 4417 to its story hub.
  const hubSlots: string[] = [];
  config.hubs.forEach((h, hi) => { for (let i = 0; i < truckCounts[hi]; i++) hubSlots.push(h.id); });
  for (let i = hubSlots.length - 1; i > 0; i--) { const j = int(0, i); [hubSlots[i], hubSlots[j]] = [hubSlots[j], hubSlots[i]]; }
  const pinIdx = Number(s.truck.unit) - 4100;
  if (pinIdx >= 0 && pinIdx < hubSlots.length && hubSlots[pinIdx] !== s.truck.hubId) {
    const swap = hubSlots.findIndex((h) => h === s.truck.hubId);
    [hubSlots[pinIdx], hubSlots[swap]] = [hubSlots[swap], hubSlots[pinIdx]];
  }
  const driversByHub = new Map<string, Driver[]>(hubs.map((h) => [h.id, drivers.filter((d) => d.hubId === h.id)]));
  const driverCursor = new Map<string, number>(hubs.map((h) => [h.id, 0]));
  const shopLeft = new Map<string, number>(hubs.map((h) => [h.id, h.id === s.workforce.hubId ? s.workforce.trucksInShop : 1 + (h.id.length % 2)]));
  const nowMs = DEMO_NOW.getTime();
  const trucks: Truck[] = hubSlots.map((hubId, i) => {
    const unit = String(4100 + i);
    const cur = driverCursor.get(hubId)!;
    driverCursor.set(hubId, cur + 1);
    const driver = driversByHub.get(hubId)![cur % driversByHub.get(hubId)!.length];
    let status: Truck["status"];
    const r = rnd();
    if (unit === s.truck.unit) status = "loaded";
    else if (shopLeft.get(hubId)! > 0 && r < 0.2) { status = "in_shop"; shopLeft.set(hubId, shopLeft.get(hubId)! - 1); }
    else status = r < 0.68 ? "loaded" : r < 0.78 ? "empty" : "at_hub";
    return { id: `T-${unit}`, unit, hubId, status, location: `${hubName(hubId)} hub, ${config.hubs.find((h) => h.id === hubId)!.state}`, driverId: driver.id, speedMph: 0, lastPingAt: iso(nowMs - int(1, 9) * 60_000) };
  });
  // Guarantee the exact in-shop counts even if the random pass fell short.
  for (const h of hubs) {
    let need = shopLeft.get(h.id)!;
    for (const t of trucks) {
      if (need <= 0) break;
      if (t.hubId === h.id && t.status === "at_hub") { t.status = "in_shop"; need--; }
    }
  }
  const trucksByHub = new Map<string, Truck[]>(hubs.map((h) => [h.id, trucks.filter((t) => t.hubId === h.id)]));
  const driverById = new Map(drivers.map((d) => [d.id, d]));

  // ---- Historical loads (12 trailing weeks) ----
  const loads: Load[] = [];
  const loadsByDay = new Map<number, Load[]>();
  const lateRate: Record<string, number> = { indiana: 0.03, charlotte: 0.045, darien: 0.035, detroit: 0.04, columbus: 0.03, cincinnati: 0.04 };
  let loadSeq = 100000;
  for (let d = -HISTORY_DAYS; d <= -1; d++) {
    const dow = dayOfWeek(d);
    const week = weekOfDay(d);
    const dayLoads: Load[] = [];
    for (const lane of lanes) {
      const weekly = laneWeekly.get(lane.id)!;
      const n = Math.max(0, Math.round((weekly * DOW_WEIGHT[dow]) / DOW_TOTAL + between(-0.6, 0.6)));
      const isStory = underSpec.has(lane.id);
      for (let i = 0; i < n; i++) {
        const hubTrucks = trucksByHub.get(lane.originHubId)!;
        const deliver = dayStart(d) + between(6, 22) * HOUR;
        const late = isStory ? (week % 2 === 1 && dow === 2 && i === 0) : rnd() < (lane.crossBorder ? 0.07 : lateRate[lane.originHubId] ?? 0.04);
        dayLoads.push({
          id: `L-${++loadSeq}`, laneId: lane.id, customerId: pick(laneCustomers.get(lane.id)!), truckId: pick(hubTrucks).id,
          pickupAt: iso(deliver - (lane.practicalMiles / 45 + 2) * HOUR), deliverAt: iso(deliver), status: "delivered",
          loadedMiles: lane.practicalMiles, emptyMiles: lane.practicalMiles * 0.05 * between(0.3, 1.7), onTime: !late, day: d,
        });
      }
    }
    loadsByDay.set(d, dayLoads);
    loads.push(...dayLoads);
  }

  // Size the synthetic carrier by adjusting the contract book once, in cents per mile.
  // Every downstream view still reads earned revenue from delivered loads and rates.
  const initialPace = annualizedLinehaul(loads.filter(l => l.day >= -28)
    .reduce((sum,l) => sum + l.loadedMiles * laneById.get(l.laneId)!.contractRatePerMile, 0));
  const scale = config.fleet.annualLinehaulTarget / initialPace;
  for (const lane of lanes) {
    const initial = lane.contractRatePerMile;
    lane.contractRatePerMile = Math.round(initial * scale * 100) / 100;
    laneBaseMarket.set(lane.id, laneBaseMarket.get(lane.id)! * (lane.contractRatePerMile / initial));
    lane.marketRatePerMile = marketRate(lane.id, 0);
  }

  // ---- Shape deadhead: scale empty miles so each hub-week lands on its target ----
  const fleetBase = [0, 5.0, 5.1, 4.9, 5.0, 5.2, 5.1, 5.0, 4.9, 5.1, 5.0, 5.2];
  const hubOffset: Record<string, number> = { indiana: -0.3, charlotte: 0.4, darien: -0.1, detroit: 0.1, columbus: -0.2, cincinnati: 0.2 };
  const need = (pctTarget: number, loaded: number) => ((pctTarget / 100) * loaded) / (1 - pctTarget / 100);
  const scaleTo = (rows: Load[], emptyTarget: number) => {
    const raw = rows.reduce((a, r) => a + r.emptyMiles, 0);
    const f = raw > 0 ? emptyTarget / raw : 0;
    for (const r of rows) r.emptyMiles = Math.round(r.emptyMiles * f);
  };
  const weeks = HISTORY_DAYS / 7;
  for (let k = 0; k < weeks; k++) {
    const wk = loads.filter((l) => weekOfDay(l.day) === k);
    const byHub = new Map<string, Load[]>(hubs.map((h) => [h.id, []]));
    for (const l of wk) byHub.get(laneById.get(l.laneId)!.originHubId)!.push(l);
    const loadedOf = (rows: Load[]) => rows.reduce((a, r) => a + r.loadedMiles, 0);
    if (k > 0) {
      for (const h of hubs) scaleTo(byHub.get(h.id)!, need(fleetBase[k] + (hubOffset[h.id] ?? 0) + between(-0.15, 0.15), loadedOf(byHub.get(h.id)!)));
      continue;
    }
    // This week: the story hub spikes; the others are solved so the fleet lands on its number.
    const storyRows = byHub.get(s.deadhead.hubId) ?? [];
    const storyEmpty = need(s.deadhead.hubThisWeekPct, loadedOf(storyRows));
    const normalEmpty = need(s.deadhead.hubNormalPct, loadedOf(storyRows));
    // Thursday loads on the three lanes come back with no freight, one lane after another, until the gap is explained.
    const candidates = detroitLaneIds.map((id) => storyRows.filter((l) => l.laneId === id && l.day === s.deadhead.thursdayDay));
    let explained = 0;
    for (let i = 0; explained < storyEmpty - normalEmpty; i++) {
      const lane = candidates[i % candidates.length];
      const next = lane?.find((l) => !l.emptyReturn);
      if (!next) { if (candidates.every((c) => c.every((l) => l.emptyReturn))) break; continue; }
      next.emptyReturn = true;
      next.emptyMiles = next.loadedMiles;
      explained += next.loadedMiles;
    }
    scaleTo(storyRows.filter((l) => !l.emptyReturn), Math.max(0, storyEmpty - explained));
    const fleetEmpty = need(s.deadhead.fleetThisWeekPct, loadedOf(wk));
    const rest = hubs.filter((h) => h.id !== s.deadhead.hubId);
    const weights = rest.map((h) => (5 + (hubOffset[h.id] ?? 0)) * loadedOf(byHub.get(h.id)!));
    const wSum = weights.reduce((a, b) => a + b, 0);
    rest.forEach((h, i) => scaleTo(byHub.get(h.id)!, ((fleetEmpty - storyEmpty) * weights[i]) / wSum));
  }

  // ---- Diesel (weekly, simulated benchmark) and cost ledger ----
  const dieselSeries = [4.14, 4.11, 4.06, 3.95, 3.87, 3.85, 3.83, 3.82, 3.8, 3.79, 3.76, 3.74];
  const diesel: DieselWeek[] = dieselSeries.map((national, week) => ({
    week, weekEndingDay: -7 * week - 1, national, midwest: Math.round((national - 0.06) * 100) / 100, lowerAtlantic: Math.round((national + 0.04) * 100) / 100,
  }));
  const { mtd, lastMonth } = monthToDate();
  const inRange = (d: number, r: { fromDay: number; toDay: number }) => d >= r.fromDay && d <= r.toDay;
  const costDays: CostDay[] = [];
  for (let d = -HISTORY_DAYS; d <= -1; d++) {
    const miles = loadsByDay.get(d)!.reduce((a, l) => a + l.loadedMiles + l.emptyMiles, 0);
    const jan = inRange(d, mtd);
    costDays.push({
      day: d, miles,
      fuel: (miles * dieselSeries[weekOfDay(d)]) / config.fleet.milesPerGallon,
      driverPay: miles * (jan ? 0.782 : 0.78), maintenance: miles * (jan ? 0.191 : 0.188), tolls: miles * (jan ? 0.061 : 0.06), other: 0,
    });
  }
  // "Other" absorbs the remainder so each month lands on its storyline cost per mile.
  const settle = (range: { fromDay: number; toDay: number }, target: number, fallback: number) => {
    const rows = costDays.filter((c) => inRange(c.day, range));
    const miles = rows.reduce((a, c) => a + c.miles, 0);
    const known = rows.reduce((a, c) => a + c.fuel + c.driverPay + c.maintenance + c.tolls, 0);
    const rate = miles > 0 ? (target * miles - known) / miles : fallback;
    for (const c of rows) c.other = c.miles * rate;
    return rate;
  };
  const otherJan = settle(mtd, s.costPerMile.mtd, 0.33);
  const otherDec = settle(lastMonth, s.costPerMile.lastMonth, 0.335);
  for (const c of costDays) if (!inRange(c.day, mtd) && !inRange(c.day, lastMonth)) c.other = c.miles * (otherJan * 0 + otherDec);

  // ---- Trucks right now: active loads, locations ----
  const activeLoads: Load[] = [];
  const activeSeq = 20400;
  const manifests: Manifest[] = [];
  const crossingLanesOf = (hubId: string) => lanes.filter((l) => l.originHubId === hubId && l.crossBorder);
  const askIdx = Number(s.manifest.askLoadId.split("-")[1]) - activeSeq;
  let seededManifestLoadId = "";
  let loadedCount = 0;
  for (const t of trucks) {
    const driver = driverById.get(t.driverId)!;
    if (t.status === "in_shop") { driver.hoursRemaining = 11; continue; }
    if (t.status === "at_hub") { driver.hoursRemaining = Math.round(between(8, 11) * 10) / 10; continue; }
    if (t.status === "empty") {
      rnd(); // preserve the original seeded sequence
      const returning = returnTrip(t.unit, t.hubId);
      t.location = nearby(interpolate(returning.track, returning.progress).point);
      t.speedMph = int(54, 66);
      continue;
    }
    const hubLanes = lanes.filter((l) => l.originHubId === t.hubId);
    // Multi-day cross-border runs make up a larger share of units currently on the road.
    const border = crossingLanesOf(t.hubId);
    let lane = rnd() < 0.36 ? pick([...border, border[0], border[0]]) : pick(hubLanes.filter((l) => !l.crossBorder));
    if (loadedCount === askIdx) lane = crossingLanesOf(t.hubId)[0];
    if (t.unit === s.truck.unit) lane = laneById.get(truckLaneId) ?? lane;
    const driveHours = lane.practicalMiles / 48 + 2;
    const progress = t.unit === s.truck.unit ? 0.61 : lane.crossBorder ? between(0.05, 0.995) : between(0.15, 0.85);
    const pickup = nowMs - driveHours * progress * HOUR;
    const id = `L-${activeSeq + loadedCount}`;
    loadedCount++;
    const customerId = t.unit === s.truck.unit ? custByName(s.truck.customer).id : pick(laneCustomers.get(lane.id)!);
    activeLoads.push({
      id, laneId: lane.id, customerId, truckId: t.id, pickupAt: iso(pickup), deliverAt: iso(pickup + driveHours * HOUR),
      status: "in_transit", loadedMiles: lane.practicalMiles, emptyMiles: 0, onTime: t.unit === s.truck.unit ? true : rnd() > 0.05, day: 0,
    });
    t.currentLoadId = id;
    t.speedMph = int(55, 67);
    if (t.unit !== s.truck.unit) rnd(); // preserve the scenario seed
    t.location = nearby(interpolate(trackFor(t.hubId, lane.destinationId), progress).point);
    driver.hoursRemaining = t.unit === s.truck.unit ? 6.5 : Math.round(between(1.5, 9.5) * 10) / 10;
    if (lane.crossBorder) {
      const isAsk = id === s.manifest.askLoadId;
      const status: Manifest["status"] = isAsk ? "draft_ready" : !seededManifestLoadId ? "draft_ready" : rnd() < 0.8 ? "accepted" : "not_started";
      if (!isAsk && !seededManifestLoadId) seededManifestLoadId = id;
      manifests.push({ loadId: id, status, crossing: lane.destination, updatedAt: iso(nowMs - int(20, 300) * 60_000) });
    }
  }

  // ---- Planned loads for tomorrow (Thursday) on the three Detroit lanes ----
  const plannedLoads: Load[] = [];
  let plannedSeq = 20700;
  const glac = custByName(s.deadhead.customer);
  for (const laneId of detroitLaneIds) {
    const lane = laneById.get(laneId)!;
    for (let i = 0; i < 2; i++) {
      const pickup = dayStart(s.deadhead.nextThursdayDay) + between(5, 9) * HOUR;
      plannedLoads.push({
        id: `L-${++plannedSeq}`, laneId, customerId: pick(laneCustomers.get(laneId)!), truckId: pick(trucksByHub.get(lane.originHubId)!.filter((t) => t.status === "at_hub")).id,
        pickupAt: iso(pickup), deliverAt: iso(pickup + (lane.practicalMiles / 48 + 2) * HOUR), status: "planned",
        loadedMiles: lane.practicalMiles, emptyMiles: lane.practicalMiles, onTime: true, day: s.deadhead.nextThursdayDay, emptyReturn: true,
      });
    }
  }
  const reassignLoadIds = [plannedLoads[0]?.id, plannedLoads[2]?.id].filter(Boolean) as string[];
  const scheduleChanges: ScheduleChange[] = [{
    customerId: glac.id, customer: glac.name, laneIds: detroitLaneIds, oldPickupDay: s.deadhead.oldDay, newPickupDay: s.deadhead.newDay,
    effectiveDay: s.deadhead.effectiveDay,
    note: `Return freight into ${hubName(s.deadhead.hubId)} now ships on ${s.deadhead.newDay}. Trucks that deliver on ${s.deadhead.oldDay} have nothing to bring back.`,
  }];

  // ---- Work orders ----
  const workOrders: WorkOrder[] = [];
  const oosTypes = ["Engine aftertreatment", "Transmission", "Brake system", "Electrical", "Cooling system"];
  const pmTypes = ["Preventive maintenance", "Tire replacement", "Inspection follow-up", "Trailer lights", "Alignment"];
  const nextMonday = calendarWeekStartDay(1);
  let wo = 5200;
  for (const t of trucks.filter((x) => x.status === "in_shop")) {
    const long = t.hubId === s.workforce.hubId;
    workOrders.push({
      id: `WO-${++wo}`, truckId: t.id, unit: t.unit, hubId: t.hubId, type: pick(oosTypes), openedAt: iso(dayStart(-int(2, 9)) + 9 * HOUR),
      status: long ? "waiting_parts" : "open", outOfService: true, estCost: int(14, 92) * 100,
      expectedBackAt: iso(dayStart(long ? nextMonday + int(4, 8) : int(1, 2)) + 15 * HOUR),
    });
  }
  for (let i = 0; i < 24; i++) {
    const t = pick(trucks.filter((x) => x.status !== "in_shop"));
    workOrders.push({ id: `WO-${++wo}`, truckId: t.id, unit: t.unit, hubId: t.hubId, type: pick(pmTypes), openedAt: iso(dayStart(-int(1, 12)) + 10 * HOUR), status: "scheduled", outOfService: false, estCost: int(2, 14) * 100 });
  }

  // ---- Capacity vs. demand by hub and calendar week ----
  const lpd = config.fleet.loadsPerDriverPerWeek;
  const capacity: CapacityWeek[] = [];
  config.hubs.forEach((h, hi) => {
    for (let off = -8; off <= 4; off++) {
      const rostered = driverCounts[hi];
      const story = h.id === s.workforce.hubId && off === s.workforce.weekOffset;
      const shopNextWeek = workOrders.filter((w) => w.hubId === h.id && w.outOfService && w.expectedBackAt && new Date(w.expectedBackAt).getTime() > dayStart(nextMonday)).length;
      const timeOff = story ? s.workforce.driversOnTimeOff : int(0, 2);
      const hos = story ? s.workforce.hosLimited : int(0, 2);
      const inShop = off === 1 ? shopNextWeek : off === 0 ? trucks.filter((t) => t.hubId === h.id && t.status === "in_shop").length : int(0, 1);
      const cap = Math.round((rostered - timeOff - inShop - hos * 0.5) * lpd);
      const target = story ? s.workforce.pct + 0.02 : 105.1 + ((hi * 37 + (off + 8) * 53) % 14) / 10;
      capacity.push({ hubId: h.id, weekOffset: off, weekStartDay: calendarWeekStartDay(off), rostered, timeOff, hosLimited: hos, trucksInShop: inShop, loadsPerDriver: lpd, capacityLoads: cap, demandLoads: story ? Math.round(cap / (target / 100)) : Math.floor(cap / (target / 100)) });
    }
  });

  // ---- Fuel card transactions, trailing 7 days ----
  const fuelTxns: FuelTxn[] = [];
  let fx = 880000;
  const anomalyTruck = trucks.find((t) => t.hubId === s.fuel.hubId && t.status === "loaded" && t.unit !== s.truck.unit) ?? trucks[0];
  const cardOf = (t: Truck) => `WEX-${(Number(t.unit) * 7 + 1311) % 9000 + 1000}`;
  for (const t of trucks) {
    if (t.status === "in_shop") continue;
    const fills = int(2, 4);
    const firstDay = int(1, 2);
    for (let i = 0; i < fills; i++) {
      // One fill per day at most, so the only close pair in the data is the storyline one.
      const d = -Math.min(7, firstDay + i * 2);
      if (t.id === anomalyTruck.id && d === s.fuel.day) continue;
      fuelTxns.push({
        id: `FX-${++fx}`, truckId: t.id, unit: t.unit, cardId: cardOf(t), gallons: between(55, 135),
        pricePerGallon: Math.round((dieselSeries[0] + between(-0.16, 0.16)) * 1000) / 1000,
        location: pick(rnd() < 0.2 ? WAYPOINTS._south : WAYPOINTS[t.hubId] ?? [hubName(t.hubId)]), at: iso(dayStart(d) + between(4, 22) * HOUR),
      });
    }
  }
  // Scale gallons so the week's card spend matches the fuel line in the cost ledger.
  const ledgerFuelWeek = costDays.filter((c) => c.day >= -7).reduce((a, c) => a + c.fuel, 0);
  const firstFill = dayStart(s.fuel.day) + 14 * HOUR + 10 * 60_000;
  const anomaly: FuelTxn[] = [
    { id: `FX-${++fx}`, truckId: anomalyTruck.id, unit: anomalyTruck.unit, cardId: cardOf(anomalyTruck), gallons: 118.4, pricePerGallon: 4.119, location: s.fuel.locations[0], at: iso(firstFill) },
    { id: `FX-${++fx}`, truckId: anomalyTruck.id, unit: anomalyTruck.unit, cardId: cardOf(anomalyTruck), gallons: 96.2, pricePerGallon: 4.189, location: s.fuel.locations[1], at: iso(firstFill + s.fuel.minutesApart * 60_000) },
  ];
  const anomalySpend = anomaly.reduce((a, x) => a + x.gallons * x.pricePerGallon, 0);
  const rawSpend = fuelTxns.reduce((a, x) => a + x.gallons * x.pricePerGallon, 0);
  const gScale = (ledgerFuelWeek - anomalySpend) / rawSpend;
  for (const x of fuelTxns) x.gallons = Math.round(x.gallons * gScale * 10) / 10;
  fuelTxns.push(...anomaly);
  fuelTxns.sort((a, b) => a.at.localeCompare(b.at));

  // ---- Tire records (only the 90 days the maintenance system exposes today) ----
  const tires: TireRecord[] = [];
  for (let i = 0; i < 140; i++) {
    const program = rnd() < 0.7;
    tires.push({ unit: pick(trucks).unit, position: pick(["Steer L", "Steer R", "Drive 1L", "Drive 1R", "Drive 2L", "Drive 2R"]), installedAt: iso(dayStart(-int(1, 90)) + 11 * HOUR), source: program ? "Sourcing program" : "Domestic", cost: program ? 87 : 300, tread32nds: int(14, 22) });
  }

  return {
    hubs, customers, lanes, drivers, trucks, loads, loadsByDay, activeLoads, plannedLoads, fuelTxns, workOrders, capacity, diesel, costDays,
    scheduleChanges, manifests, tires, marketRate,
    story: { detroitLaneIds, underpricedLaneIds, anomalyCardId: cardOf(anomalyTruck), anomalyUnit: anomalyTruck.unit, anomalyLocation: s.fuel.locations[0], seededManifestLoadId, reassignLoadIds },
  };
}

export const DAY_MS = DAY;
