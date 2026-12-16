// Single place for everything that is unconfirmed or tunable.
// Gregory: change values here. Nothing below is hard-coded elsewhere.

export type BadgeKind =
  | "Connected"
  | "Via McLeod"
  | "Upgrade in January"
  | "Write-restricted"
  | "Sensitive"
  | "Requested"
  | "Proposed";

export type SystemAccess = "read" | "via_mcleod" | "write_restricted" | "not_connected";

export interface SystemConfig {
  id: string;
  name: string; // exactly as written on the client's slide
  category: string;
  categoryConfirmed: boolean;
  badges: BadgeKind[];
  badgesAfterJanuary?: BadgeKind[];
  access: SystemAccess;
  holds: string;
  note?: string;
  january?: string;
  sensitive?: boolean;
  onPrem?: boolean;
  kpis: string[];
  directors: string[];
  /** toolId -> reason. Calls to these tools return status "degraded". */
  degradedTools?: Record<string, string>;
}

export interface AgentConfig {
  id: string;
  name: string;
  watches: string;
  cadence: string;
  systems: string[];
  canWrite: boolean;
  writeNote?: string;
  restricted?: boolean;
}

export interface DirectorConfig {
  slug: string;
  name: string;
  state: "built" | "preview";
  kpis: string[];
  systems: string[];
  agents: AgentConfig[];
  /** Roles that may open this director's detail page. */
  visibleTo: ("ceo" | "vp_operations")[];
  sampleExceptions?: { severity: "high" | "medium" | "low"; title: string; summary: string }[];
}

export interface HubConfig {
  id: string;
  name: string;
  state: string;
  /** Approximate point used only to estimate mileage between hubs. */
  lat: number;
  lon: number;
  /** Share of trucks and drivers based at this hub. Must sum to 1. */
  share: number;
  verified: boolean;
}

const env = (k: string | undefined, fallback: string) => (k && k.length > 0 ? k : fallback);

export const config = {
  seed: "transportation-brain-v1",

  company: {
    name: env(process.env.NEXT_PUBLIC_COMPANY_NAME, "Your Company"), // UNCONFIRMED
  },

  fleet: {
    annualLinehaulTarget: 100_000_000, // Scenario sizing only. Never used as a dashboard result.
    trucks: 420, // illustrative tractor count
    drivers: 460, // UNKNOWN, placeholder
    loadsPerDriverPerWeek: 4.5,
    milesPerGallon: 6.2,
  },

  // Demo clock. Everything renders relative to this instant.
  clock: {
    now: env(process.env.NEXT_PUBLIC_DEMO_NOW, "2027-01-20T06:00:00-05:00"),
    timeZone: "America/New_York",
    utcOffsetMinutes: -300,
    briefGeneratedAt: "5:45 AM",
  },

  // Heard on the call. Spellings and locations are UNVERIFIED.
  hubs: [
    { id: "indiana", name: "Indiana", state: "IN", lat: 39.77, lon: -86.16, share: 0.17, verified: false },
    { id: "charlotte", name: "Charlotte", state: "NC", lat: 35.23, lon: -80.84, share: 0.15, verified: false },
    { id: "darien", name: "Darien", state: "IL", lat: 41.75, lon: -87.97, share: 0.16, verified: false },
    { id: "detroit", name: "Detroit", state: "MI", lat: 42.33, lon: -83.05, share: 0.18, verified: false },
    { id: "columbus", name: "Columbus", state: "OH", lat: 39.96, lon: -83.0, share: 0.17, verified: false },
    { id: "cincinnati", name: "Cincinnati", state: "OH", lat: 39.1, lon: -84.51, share: 0.17, verified: false },
  ] as HubConfig[],

  // Public border geography. Contract lane pairings and activity are hypothetical.
  crossings: [
    { id: "mx_a", name: "Laredo", partner: "Nuevo Laredo", country: "MX", lat: 27.5, lon: -99.5 },
    { id: "mx_b", name: "El Paso", partner: "Ciudad Juárez", country: "MX", lat: 31.8, lon: -106.4 },
    { id: "calexico", name: "Calexico", partner: "Mexicali", country: "MX", lat: 32.67, lon: -115.5 },
    { id: "otay", name: "Otay Mesa", partner: "Tijuana", country: "MX", lat: 32.55, lon: -116.94 },
    { id: "nogales", name: "Nogales", partner: "Nogales, Sonora", country: "MX", lat: 31.34, lon: -110.94 },
    { id: "del_rio", name: "Del Rio", partner: "Ciudad Acuña", country: "MX", lat: 29.35, lon: -100.93 },
    { id: "eagle_pass", name: "Eagle Pass", partner: "Piedras Negras", country: "MX", lat: 28.71, lon: -100.51 },
    { id: "tecate", name: "Tecate", partner: "Tecate, Baja California", country: "MX", lat: 32.58, lon: -116.63 },
    { id: "windsor", name: "Detroit–Windsor", partner: "Windsor", country: "CA", lat: 42.31, lon: -83.06 },
    { id: "port_huron", name: "Port Huron", partner: "Sarnia", country: "CA", lat: 42.99, lon: -82.43 },
  ] as {id:string;name:string;partner:string;country:"MX"|"CA";lat:number;lon:number}[],

  gatewayLanes: {
    indiana: ["mx_a", "mx_b", "del_rio", "windsor"],
    charlotte: ["mx_a", "eagle_pass", "nogales", "windsor"],
    darien: ["mx_a", "mx_b", "calexico", "port_huron"],
    detroit: ["mx_a", "del_rio", "otay", "mx_b"],
    columbus: ["mx_a", "eagle_pass", "tecate", "windsor"],
    cincinnati: ["mx_a", "nogales", "calexico", "port_huron"],
  } as Record<string, string[]>,

  // Targets from the recorded call.
  kpis: {
    deadhead: { target: 5.0, industry: 10.0, watch: 6.0 },
    revenueLift: { min: 10, max: 15 },
    costPerMile: { baseline: 1.98, watch: 2.05 },
    workforce105: { target: 105, watch: 102 },
    rateIndex: { target: 100, watch: 95 },
    onTime: { target: 97.0, watch: 95.0 },
    premiumLane: { minOnTime: 98, maxRateIndex: 92 },
  },

  roles: {
    ceo: { label: "CEO", person: "Owner" },
    vp_operations: { label: "VP Operations", person: "VP Operations" },
  },

  systems: [
    {
      id: "samsara", name: "Samsara", category: "Telematics", categoryConfirmed: true,
      badges: ["Connected"], access: "read",
      holds: "Truck location, engine data, driver behavior.",
      kpis: ["On-time %", "Deadhead %"], directors: ["operations", "safety"],
    },
    {
      id: "mcleod", name: "McLeod", category: "TMS", categoryConfirmed: true,
      badges: ["Connected", "Upgrade in January"], badgesAfterJanuary: ["Connected"], access: "read",
      holds: "Loads, dispatch, customers and lanes. McLeod Finance requires administrator access.",
      january: "The upgrade is expected to open more fields to read. Which ones is a discovery item.",
      kpis: ["Deadhead %", "Workforce 105", "Rate index", "On-time %", "Cost per mile"],
      directors: ["operations", "pricing", "finance", "crossborder"],
    },
    {
      id: "tmt", name: "TMT", category: "Maintenance", categoryConfirmed: true,
      badges: ["Connected", "Upgrade in January"], badgesAfterJanuary: ["Connected"], access: "read",
      holds: "Work orders, parts and tire records. The maintenance API is in use. Read-only SQL access is planned.",
      january: "Tire history is limited to 90 days today. The upgrade is expected to open the full history.",
      kpis: ["Workforce 105", "Cost per mile"], directors: ["maintenance", "operations"],
      degradedTools: {
        "tmt.getTireHistory": "Tire history limited to 90 days in this sample. Verify API and SQL coverage.",
      },
    },
    {
      id: "pcmiler", name: "PC Miler", category: "Routing and mileage", categoryConfirmed: true,
      badges: ["Via McLeod"], access: "via_mcleod",
      holds: "Practical miles between points.",
      note: "McLeod provides access to PC Miler.",
      january: "Depends on McLeod. What it exposes may change with the McLeod upgrade.",
      kpis: ["Deadhead %"], directors: ["operations", "pricing"],
    },
    {
      id: "xpertfuel", name: "Xpert Fuel", category: "Fuel optimization", categoryConfirmed: true,
      badges: ["Via McLeod"], access: "via_mcleod",
      holds: "Fuel plan compliance by driver.",
      note: "The ExpertFuel SQL connector awaits database views. The November map showed access through McLeod.",
      january: "The earlier McLeod upgrade plan did not establish a date for the SQL views.",
      kpis: ["Cost per mile"], directors: ["finance", "operations"],
    },
    {
      id: "litecheck", name: "LiteCheck", category: "Operations", categoryConfirmed: false,
      badges: ["Connected"], access: "read",
      holds: "Not confirmed. We need to ask what this system does in the operation.",
      kpis: [], directors: [],
    },
    {
      id: "gmtransport", name: "GMTransport", category: "Operations", categoryConfirmed: false,
      badges: ["Connected"], access: "read",
      holds: "Not confirmed. We need to ask what this system does in the operation.",
      kpis: [], directors: [],
    },
    {
      id: "eia", name: "DOE (eia)", category: "Public data", categoryConfirmed: true,
      badges: ["Connected"], access: "read",
      holds: "Diesel price benchmarks.",
      kpis: ["Cost per mile"], directors: ["finance"],
    },
    {
      id: "fmcsa", name: "FMCSA", category: "Public data", categoryConfirmed: true,
      badges: ["Connected"], access: "read",
      holds: "Carrier safety and compliance data.",
      kpis: [], directors: ["safety"],
    },
    {
      id: "dat", name: "DAT", category: "Freight market rates", categoryConfirmed: true,
      badges: ["Connected"], access: "read",
      holds: "Market rate benchmarks by lane.",
      note: "DAT is outside the production group. Market rates are illustrative.",
      kpis: ["Rate index"], directors: ["pricing"],
    },
    {
      id: "wex", name: "WEX", category: "Fuel cards", categoryConfirmed: true,
      badges: ["Connected"], access: "read",
      holds: "WEX EFS fuel card transactions.",
      kpis: ["Cost per mile"], directors: ["finance"],
    },
    {
      id: "prepass", name: "PrePass", category: "Tolls and bypass", categoryConfirmed: true,
      badges: ["Connected"], access: "read",
      holds: "Toll and weigh-station activity.",
      note: "PrePass is outside the production group. API documentation is pending.",
      kpis: ["Cost per mile"], directors: ["finance", "safety"],
    },
    {
      id: "contpaqi", name: "CONTPAQ i", category: "Accounting and payroll (Mexico)", categoryConfirmed: true,
      badges: ["Connected", "Sensitive"], access: "read", sensitive: true,
      holds: "A daily, read-only copy of the CONTPAQi Nóminas report.",
      note: "Payroll role only. The copy excludes personal IDs, pay and bank details.",
      kpis: ["Cost per mile"], directors: ["finance"],
    },
    {
      id: "borderconnect", name: "BorderConnect", category: "Customs eManifest", categoryConfirmed: true,
      badges: ["Write-restricted", "Sensitive"], access: "write_restricted", sensitive: true,
      holds: "Customs eManifests for cross-border loads. The November map flagged filings as “Destructive API - Check Process”.",
      note: "BorderConnect access is unconfirmed. Filing requests stay in the demo.",
      kpis: ["On-time %"], directors: ["crossborder"],
    },
    {
      id: "onprem_sql", name: "On-prem SQL", category: "Database", categoryConfirmed: true,
      badges: ["Connected"], access: "read", onPrem: true,
      holds: "Synchronized reports on the local SQL server.",
      note: "Read-only SQL reporting is planned. The cost ledger uses sample records.",
      kpis: ["Cost per mile"], directors: ["finance", "pricing"],
    },
    {
      id: "argus", name: "Argus TPS", category: "Requested", categoryConfirmed: true,
      badges: ["Requested"], access: "not_connected",
      holds: "Not connected. New request.", kpis: [], directors: [],
    },
    {
      id: "ryder", name: "Ryder LMS", category: "Requested", categoryConfirmed: true,
      badges: ["Requested"], access: "not_connected",
      holds: "Not connected. New request.", kpis: [], directors: [],
    },
    {
      id: "cargado", name: "Cargado", category: "Requested", categoryConfirmed: true,
      badges: ["Requested"], access: "not_connected",
      holds: "Not connected. New request.", kpis: [], directors: [],
    },
    {
      id: "hotelengine", name: "hotelengine", category: "Requested", categoryConfirmed: true,
      badges: ["Requested"], access: "not_connected",
      holds: "Not connected. The slide notes \"OMNI API (Hotel Engine not available)\".",
      kpis: [], directors: [],
    },
  ] as SystemConfig[],

  // Context from the client's diagram only, no desktop adapters.
  desktopClients: [
    { name: "Claude", tools: ["Microsoft 365","Box","Chrome","GoDaddy","ZoomInfo","PLAUD","Spotify"] },
    { name: "ChatGPT", tools: ["Microsoft 365","Box","ZoomInfo","PLAUD","RingCentral","Spotify"] },
    { name: "Perplexity", tools: ["Microsoft 365","Box","ZoomInfo"] },
    { name: "Grok", tools: ["Microsoft 365"] },
  ],
  // Department list is NOT confirmed by the client. Defaults from the handoff.
  directors: [
    {
      slug: "operations", name: "Operations", state: "built", visibleTo: ["ceo", "vp_operations"],
      kpis: ["Deadhead %", "Workforce 105", "Cost per mile", "On-time %"],
      systems: ["mcleod", "samsara", "pcmiler", "tmt"],
      agents: [
        { id: "deadhead_analyst", name: "Deadhead Analyst", watches: "Empty miles by hub and lane, against the 5.0% target.", cadence: "Every night at 2:00 AM", systems: ["mcleod", "pcmiler"], canWrite: false },
        { id: "capacity_planner", name: "Capacity Planner", watches: "Driver capacity against contracted demand for the next four weeks.", cadence: "Every night at 2:30 AM", systems: ["mcleod", "tmt"], canWrite: true, writeNote: "Can draft a weekly dispatch plan for approval. Cannot change shop release dates." },
        { id: "dispatch_monitor", name: "Dispatch Monitor", watches: "Loads that will return empty, and where truck X is right now.", cadence: "Every 15 minutes", systems: ["mcleod", "samsara"], canWrite: true, writeNote: "Can draft a load reassignment. A person must approve it." },
        { id: "ontime_tracker", name: "On-Time Tracker", watches: "Deliveries against appointment times, by hub and customer tier.", cadence: "Every hour", systems: ["mcleod", "samsara"], canWrite: false },
      ],
    },
    {
      slug: "pricing", name: "Pricing and Revenue", state: "built", visibleTo: ["ceo"],
      kpis: ["Rate index", "Revenue per mile", "Premium lane count"],
      systems: ["mcleod", "dat", "pcmiler", "onprem_sql"],
      agents: [
        { id: "lane_profitability", name: "Lane Profitability", watches: "Revenue and cost by lane.", cadence: "Every night", systems: ["mcleod", "pcmiler"], canWrite: false },
        { id: "rate_index_monitor", name: "Rate Index Monitor", watches: "Contract rates against market rates, lane by lane.", cadence: "Every night at 3:00 AM", systems: ["mcleod", "dat"], canWrite: true, writeNote: "Can draft a rate change. A person must approve it." },
        { id: "contract_renewal_watch", name: "Contract Renewal Watch", watches: "Contracts coming up for renewal.", cadence: "Weekly", systems: ["mcleod"], canWrite: false },
      ],
    },
    {
      slug: "maintenance", name: "Maintenance and Assets", state: "built", visibleTo: ["ceo"],
      kpis: ["Trucks out of service", "Tire cost per mile", "Open work orders"],
      systems: ["tmt", "samsara"],
      agents: [
        { id: "tire_program", name: "Tire Program", watches: "Tire installs, wear, and cost against the sourcing program.", cadence: "Weekly", systems: ["tmt"], canWrite: false },
        { id: "work_order_triage", name: "Work Order Triage", watches: "Open work orders and trucks out of service.", cadence: "Every hour", systems: ["tmt"], canWrite: false },
        { id: "asset_protection", name: "Asset Protection", watches: "Engine fault codes and unusual equipment use.", cadence: "Every hour", systems: ["samsara", "tmt"], canWrite: false },
      ],
      sampleExceptions: [
        { severity: "medium", title: "Three Columbus trucks waiting on parts", summary: "All three are expected back after next Monday. This is part of the Workforce 105 gap." },
        { severity: "low", title: "Tire history stops at 90 days", summary: "Full tire life needs more history than the sample includes." },
      ],
    },
    {
      slug: "safety", name: "Safety and Compliance", state: "built", visibleTo: ["ceo"],
      kpis: ["Driver safety score", "Inspections", "Harsh events per 1,000 miles"],
      systems: ["samsara", "fmcsa", "prepass"],
      agents: [
        { id: "driver_coaching", name: "Driver Coaching", watches: "Harsh braking, speeding, and idle time by driver.", cadence: "Every night", systems: ["samsara"], canWrite: false },
        { id: "fmcsa_watch", name: "FMCSA Watch", watches: "Public carrier safety data.", cadence: "Weekly", systems: ["fmcsa"], canWrite: false },
        { id: "inspection_tracker", name: "Inspection Tracker", watches: "Roadside inspections and weigh-station activity.", cadence: "Every night", systems: ["fmcsa", "prepass"], canWrite: false },
      ],
      sampleExceptions: [
        { severity: "medium", title: "Sample: five drivers below the coaching line", summary: "Static example. The live version would list drivers whose safety score dropped two weeks in a row." },
        { severity: "low", title: "Sample: inspection count up at one hub", summary: "Static example of what this director would flag." },
      ],
    },
    {
      slug: "finance", name: "Finance", state: "built", visibleTo: ["ceo"],
      kpis: ["Cost per mile", "Fuel spend", "Payroll access (restricted)"],
      systems: ["wex", "eia", "xpertfuel", "prepass", "contpaqi", "onprem_sql"],
      agents: [
        { id: "fuel_spend", name: "Fuel Spend", watches: "Fuel card purchases and anything that does not add up.", cadence: "Every night at 3:30 AM", systems: ["wex", "samsara", "xpertfuel"], canWrite: false },
        { id: "cost_per_mile", name: "Cost per Mile", watches: "Operating cost per mile against the $1.98 baseline.", cadence: "Every night at 4:00 AM", systems: ["onprem_sql", "mcleod", "wex", "eia", "tmt"], canWrite: false },
        { id: "payroll_summary", name: "Payroll Access", watches: "Permission to read the daily CONTPAQi report.", cadence: "On request", systems: ["contpaqi"], canWrite: false, restricted: true },
      ],
    },
    {
      slug: "crossborder", name: "Cross-Border", state: "built", visibleTo: ["ceo"],
      kpis: ["Manifests on time", "Crossing delay", "Cross-border on-time %"],
      systems: ["borderconnect", "mcleod", "samsara"],
      agents: [
        { id: "emanifest_prep", name: "eManifest Prep", watches: "Cross-border loads that need a customs eManifest.", cadence: "Every 30 minutes", systems: ["borderconnect", "mcleod"], canWrite: true, writeNote: "Can draft a filing. It never files. A person must approve it." },
        { id: "crossing_delays", name: "Crossing Delays", watches: "Trucks waiting at a crossing longer than usual.", cadence: "Every 15 minutes", systems: ["samsara", "borderconnect"], canWrite: false },
      ],
      sampleExceptions: [
        { severity: "low", title: "Sample: crossing wait above normal", summary: "Static example. The live version would compare wait time to the usual for that day and hour." },
      ],
    },
  ] as DirectorConfig[],

  ceoAgent: { id: "ai_ceo", name: "AI CEO" },
};

export const systemById = (id: string) => config.systems.find((s) => s.id === id);
export const directorBySlug = (slug: string) => config.directors.find((d) => d.slug === slug);
export const hubById = (id: string) => config.hubs.find((h) => h.id === id);
export function agentById(id: string): (AgentConfig & { directorSlug: string }) | undefined {
  for (const d of config.directors) {
    const a = d.agents.find((x) => x.id === id);
    if (a) return { ...a, directorSlug: d.slug };
  }
  return undefined;
}
export function actorName(id: string): string {
  if (id === "user") return "You";
  if (id === config.ceoAgent.id) return config.ceoAgent.name;
  const d = config.directors.find((x) => `${x.slug}_director` === id);
  if (d) return `${d.name} Director`;
  return agentById(id)?.name ?? id;
}
