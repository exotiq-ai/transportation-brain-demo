import { config } from "@/lib/config";
import type { Point, Connection } from "./architecture";

// These describe the shared drawing, not the availability of the demo adapters.
export type Stage = "production" | "indirect" | "off" | "next" | "request" | "omitted";
export const stageLabel: Record<Stage, string> = {
  production: "In production",
  indirect: "Via McLeod",
  off: "Off or mock",
  next: "Next · read only",
  request: "Requested",
  omitted: "November only",
};
export type Source = {
  id: string;
  name: string;
  stage: Stage;
  note: string;
  use: string;
  check: string;
  mark?: string;
  permission?: "Admin" | "Payroll";
};
export const inventory: Source[] = [
  {
    id: "mcleod",
    name: "McLeod",
    stage: "production",
    note: "Operations",
    use: "Start with dispatch, booked loads and assigned equipment. Finance has its own access boundary.",
    check:
      "Reconcile a week of contracted loads with the dispatch report. Confirm how a rescheduled pickup is counted.",
  },
  {
    id: "mcleod-finance",
    name: "McLeod Finance",
    stage: "production",
    note: "Admin only",
    permission: "Admin",
    mark: "mcleod",
    use: "Financial data has a separate administrator entitlement. An executive title alone does not grant access.",
    check: "Identify an approved financial summary and its owner before using it for margin or revenue decisions.",
  },
  {
    id: "samsara",
    name: "Samsara",
    stage: "production",
    note: "Official specification",
    use: "Compare the latest vehicle position to dispatch. Playback in this demonstration uses simulated positions.",
    check: "Check unit IDs, timestamps, update frequency and which driver fields the role may read.",
  },
  {
    id: "tmt",
    name: "TMT",
    stage: "production",
    note: "Maintenance API",
    use: "A production API appears on the map. A separate read-only SQL connection is planned.",
    check: "Verify open work orders, estimated releases and maintenance sign-off before counting a truck as available.",
  },
  {
    id: "wex",
    name: "WEX EFS",
    stage: "production",
    note: "SOAP · 3 queries validated",
    use: "The map reports three validated queries. It does not identify them. The receipt review here illustrates a possible use.",
    check: "Confirm which queries return card, time, location and unit before comparing two fills.",
  },
  {
    id: "meraki",
    name: "Meraki",
    stage: "production",
    note: "Admin only",
    permission: "Admin",
    use: "Network administration is separate from dispatch. This source has no simulated business read.",
    check: "Leave this source with IT unless an approved operational question needs it.",
  },
  {
    id: "litecheck",
    name: "LiteCheck",
    stage: "production",
    note: "Scope to confirm",
    use: "The connector is listed in production with no business fields specified.",
    check: "Confirm its owner, a sample record and the decision it supports.",
  },
  {
    id: "gmtransport",
    name: "GM Transport",
    stage: "production",
    note: "Scope to confirm",
    use: "The connector is listed in production. Its use in individual workflows is unconfirmed.",
    check: "Agree which records it owns before combining it with dispatch data.",
  },
  {
    id: "eia",
    name: "DOE (EIA)",
    stage: "production",
    note: "Diesel price",
    use: "Use a published diesel benchmark to separate price movement from changes in fuel consumption.",
    check: "Match geography and reporting week to the fleet comparison.",
  },
  {
    id: "fmcsa",
    name: "FMCSA",
    stage: "production",
    note: "Scope to confirm",
    use: "The safety source is listed in production. The checks in this prototype are simulated.",
    check: "Confirm permitted records and their publication dates with Safety.",
  },
  {
    id: "contpaqi",
    name: "CONTPAQi Nóminas",
    stage: "production",
    note: "Daily SQL · Payroll role",
    permission: "Payroll",
    use: "A daily read-only copy is reserved for the Payroll role. Personal identifiers, salaries and bank details are excluded.",
    check: "Neither demo role inherits Payroll. A denied request should leave a record without exposing amounts.",
  },
  {
    id: "pcmiler",
    name: "PC Miler",
    stage: "indirect",
    note: "Via McLeod",
    use: "Mileage comes through McLeod. It is not counted as a separate direct production connection.",
    check: "Confirm which mileage field is used when dispatch evaluates a return load.",
  },
  {
    id: "dat",
    name: "DAT",
    stage: "off",
    note: "Freight · Analytics",
    use: "The map groups DAT Freight, Network and Analytics under off, mock or no API. Lane benchmarks and contract upside here are examples.",
    check: "Obtain an authorized benchmark and agree on the lane and date basis before proposing actual prices.",
  },
  {
    id: "prepass",
    name: "PrePass",
    stage: "off",
    note: "API docs missing",
    use: "PrePass appears in the off or mock group. The toll and bypass figures in the demo are placeholders.",
    check: "Obtain API documentation and confirm account coverage.",
  },
  {
    id: "xpertfuel",
    name: "ExpertFuel SQL",
    stage: "next",
    note: "Views pending",
    mark: "sql",
    use: "The connector is described as ready, with SQL views outstanding. The previous map showed Xpert Fuel through McLeod and a scheduled export.",
    check: "Confirm the product name and read-only views before attributing fuel compliance to this feed.",
  },
  {
    id: "tmt-sql",
    name: "TMT SQL",
    stage: "next",
    note: "Read only",
    mark: "sql",
    use: "A second maintenance path is planned. The production TMT API is separate.",
    check: "Identify the history that requires SQL and the work-order key shared with the API.",
  },
  {
    id: "onprem_sql",
    name: "Reporting SQL",
    stage: "next",
    note: "Synced reports",
    mark: "sql",
    use: "Local synchronized reports are in the next read-only group. Their refresh time and coverage still need validation.",
    check: "Verify the source period and reconciliation totals before using costs in the morning brief.",
  },
  ...[
    ["argus", "Argus TPS"],
    ["ryder", "Ryder LMS"],
    ["cargado", "Cargado"],
  ].map(([id, name]): Source => ({
    id,
    name,
    stage: "request",
    note: "Requested",
    use: "Awaiting documentation and credentials. No connection is drawn.",
    check: "Confirm a business owner and review a CSV or OpenAPI description with IT.",
  })),
  ...[
    ["borderconnect", "BorderConnect"],
    ["hotelengine", "Hotel Engine"],
    ["soundcloud", "SoundCloud"],
  ].map(([id, name]): Source => ({
    id,
    name,
    stage: "omitted",
    note: "Status unconfirmed",
    use: "Shown on the November map and absent from the December revision. Omission alone does not establish removal.",
    check:
      id === "borderconnect"
        ? "Confirm the current filing process and release authority. Every border action here is a rehearsal."
        : "Ask whether this request is still in scope.",
  })),
];
export const bySource: Record<string, Source | undefined> = Object.fromEntries(inventory.map((s) => [s.id, s]));
export const groupFor = (stage: Stage) => inventory.filter((s) => s.stage === stage);
export const decemberClients = [
  { name: "Claude", tools: ["Box", "GoDaddy", "Chrome", "ZoomInfo", "PLAUD", "Spotify"] },
  { name: "ChatGPT", tools: ["Box", "ZoomInfo", "PLAUD", "Spotify"] },
  { name: "Perplexity", tools: ["Box", "ZoomInfo"] },
  { name: "Grok", tools: [] },
].map((c) => ({ ...c, office: ["Outlook", "Excel", "Word", "SharePoint", "OneDrive"], connected: c.name !== "Grok" }));
export const controls = [
  "Entra ID · User OAuth",
  "Role-based visibility",
  "Sensitive data masking",
  "Call-by-call audit",
  "Encrypted secrets · DPAPI",
];
export const pilotIds = ["mcleod", "tmt", "samsara"];
export const currentRequests = groupFor("request").map((s) => s.id);
const sql = groupFor("next").map((s) => s.id);

export function december(proposed = false) {
  const nodes: Point[] = [],
    links: Connection[] = [];
  const add = (
    id: string,
    kind: Point["kind"],
    title: string,
    x: number,
    y: number,
    width: number,
    height: number,
    sub?: string,
  ) => nodes.push({ id, kind, title, x, y, width, height, sub });
  const link = (
    from: string,
    to: string,
    style: Connection["style"] = "standard",
    direction: Connection["direction"] = "right",
  ) => links.push({ from, to, style, direction });
  const cap = (id: string, title: string, x: number, y: number, width: number) =>
    add(id, "caption", title, x, y, width, 24);
  const src = (id: string, x: number, y: number, w: number, h = 48) => {
    const s = bySource[id]!;
    add(id, "system", s.name, x, y, w, h, s.note);
  };
  const prod = groupFor("production");
  cap("prodTitle", "In production · " + prod.length, 0, 8, 237);
  prod.forEach(({ id }, i) => {
    src(id, 0, 54 + i * 55, 230);
    link(id, "mcp", "live");
  });
  src("pcmiler", 281, 12, 162);
  link("pcmiler", "mcleod", "via", "left");
  cap("offTitle", "Off or mock", 475, 0, 221);
  src("dat", 475, 32, 170);
  src("prepass", 655, 32, 170);
  for (const id of ["dat", "prepass"]) link(id, "mcp", "off", "down");
  add("mcp", "mcp", "MCP Server", 372, 168, 236, 264, "IIS · .NET 10");
  cap("nextTitle", "Next · SQL", 313, 459, 104);
  sql.forEach((id, i) => {
    src(id, 313 + i * 174, 513, 165, 48);
    link(id, "mcp", "next", "up");
  });
  cap("requestsTitle", "Requested · 3", 313, 581, 290);
  currentRequests.forEach((id, i) => src(id, 313 + i * 174, 611, 165, 46));
  if (!proposed) {
    add("cloudflare", "layer", "Cloudflare", 660, 180, 163, 136, "Tunnel + WAF");
    add("internal", "layer", "Internal apps", 660, 363, 163, 68, "Service API · Next");
    link("mcp", "cloudflare", "native");
    link("mcp", "internal", "next");
    cap("clientTitle", "AI clients", 885, 0, 184);
    cap("toolsTitle", "Native connections", 1112, 0, 258);
    const y = [34, 205, 372, 536],
      h = [153, 150, 147, 121];
    decemberClients.forEach((c, i) => {
      add(
        c.name,
        "client",
        c.name,
        881,
        y[i] + h[i] / 2 - 35,
        184,
        70,
        c.connected ? "OAuth connected" : "Trial · Unconfirmed",
      );
      add("tools-" + c.name, "services", c.name, 1112, y[i], 254, h[i]);
      link("cloudflare", c.name, c.connected ? "native" : "trial");
      link(c.name, "tools-" + c.name, "native");
    });
  } else {
    add("internal", "layer", "Internal apps", 654, 232, 170, 84, "Service API · Next");
    link("mcp", "internal", "next");
    cap("briefTitle", "Proposed OS", 876, 0, 177);
    add("p-owner", "role", "CEO", 874, 63, 177, 70, "Escalations");
    add("data", "layer", "Shared KPIs", 874, 170, 177, 70, "Evidence & rules");
    add("ceo", "layer", "Decision queue", 874, 284, 177, 76, "Human review");
    add("p-leaders", "role", "VP Operations", 874, 408, 177, 75, "Dispatch actions");
    link("internal", "data", "proposed");
    link("data", "ceo", "proposed", "down");
    link("data", "p-owner", "proposed", "up");
    link("ceo", "p-leaders", "proposed", "down");
    cap("deptTitle", "Departments", 1112, 0, 236);
    config.directors.forEach((d, i) => {
      add("d-" + d.slug, "director", d.name, 1112, 45 + i * 103, 244, 72, d.agents.length + " agents");
      link("ceo", "d-" + d.slug, "proposed");
    });
  }
  return { nodes, links };
}

export function decemberFocus(id: string, nodes: Point[], proposed = false) {
  const ids = nodes.map((n) => n.id);
  if (id === "all" || !id) return new Set(ids);
  if (id === "requested" || currentRequests.includes(id)) return new Set(["requestsTitle", ...currentRequests]);
  if (id === "off") return new Set(["offTitle", "dat", "prepass", "mcp"]);
  if (id === "next") return new Set(["nextTitle", "mcp", "internal", ...sql]);
  if (id === "production") return new Set(["prodTitle", "mcp", "pcmiler", ...groupFor("production").map((s) => s.id)]);
  if (id === "access") return new Set(["mcp", "mcleod-finance", "meraki", "contpaqi"]);
  if (id === "usage" || id === "cloudflare")
    return new Set(nodes.filter((n) => n.kind !== "system" && n.kind !== "caption").map((n) => n.id));
  if (id === "pilot")
    return new Set([...pilotIds, "mcp", "internal", ...(proposed ? ["data", "ceo", "p-leaders", "d-operations"] : [])]);
  if (id === "internal")
    return new Set(["mcp", "internal", ...(proposed ? ["data", "ceo", "p-leaders", "p-owner"] : [])]);
  if (id === "fuel") return new Set(["mcp", "wex", "xpertfuel", "eia"]);
  const key = id.replace(/^tools-/, "");
  if (decemberClients.some((c) => c.name === key)) return new Set(["mcp", "cloudflare", key, "tools-" + key]);
  return new Set([
    "mcp",
    key,
    ...(key === "pcmiler" ? ["mcleod"] : []),
    ...(proposed ? ["internal", "data", "ceo"] : []),
  ]);
}

// On small screens draw just the selected branch. Never connect a requested tool.
export function decemberPhone(id: string, client: string, proposed = false) {
  const graph = december(proposed);
  const nodes: Point[] = [],
    links: Connection[] = [];
  function put(key: string, x: number, y: number, width: number, height: number) {
    const p = graph.nodes.find((n) => n.id === key);
    if (p) nodes.push({ ...p, x, y, width, height });
  }
  const down = (from: string, to: string) => {
    const rule = graph.links.find((l) => l.from === from && l.to === to);
    if (rule) links.push({ ...rule, direction: "down" });
  };
  if (id === "requested" || currentRequests.includes(id)) {
    put("requestsTitle", 23, 0, 234, 24);
    currentRequests.forEach((key, i) => put(key, 23, 42 + 65 * i, 234, 54));
    return { nodes, links };
  }
  const from = id === "fuel" ? "xpertfuel" : id;
  put(from, 45, 0, 235, 54);
  let base = from,
    y = 82;
  if (id === "pcmiler") {
    put("mcleod", 45, y, 235, 54);
    down(from, "mcleod");
    y += 79;
    base = "mcleod";
  }
  put("mcp", 40, y, 245, 66);
  down(base, "mcp");
  y += 91;
  if (["off", "next"].includes(bySource[from]?.stage ?? "")) return { nodes, links };
  if (proposed || client === "internal") {
    put("internal", 45, y, 235, 56);
    down("mcp", "internal");
    y += 82;
    if (proposed) {
      put("data", 45, y, 235, 56);
      down("internal", "data");
      put("ceo", 45, y + 78, 235, 56);
      down("data", "ceo");
    }
  } else {
    put("cloudflare", 51, y, 223, 55);
    down("mcp", "cloudflare");
    y += 78;
    put(client, 45, y, 235, 56);
    down("cloudflare", client);
    y += 79;
    put("tools-" + client, 32, y, 261, client === "Grok" ? 101 : 145);
    down(client, "tools-" + client);
  }
  return { nodes, links };
}
