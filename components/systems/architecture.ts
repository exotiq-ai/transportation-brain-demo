import { config, systemById, type BadgeKind, type SystemConfig } from "@/lib/config";

export const badgesOf = (s: SystemConfig, january: boolean) =>
  january && s.badgesAfterJanuary ? s.badgesAfterJanuary : s.badges;

// Each Microsoft branch is transcribed separately. The original ChatGPT branch
// omits Word and the Perplexity branch only shows Outlook and SharePoint.
export const officeByClient: Record<string, readonly string[]> = {
  Claude: ["Outlook", "PowerPoint", "Excel", "Word", "SharePoint", "OneDrive"],
  ChatGPT: ["Outlook", "PowerPoint", "Excel", "SharePoint", "OneDrive"],
  Perplexity: ["Outlook", "SharePoint"],
  Grok: ["Outlook", "PowerPoint", "Excel", "Word", "SharePoint", "OneDrive"],
};
export const clients = config.desktopClients.map(({ name, tools }) => ({
  name,
  tools: tools.filter((name) => name !== "Microsoft 365"),
  office: officeByClient[name],
}));
export const dashedTool = (client: string, tool: string) =>
  tool === "Spotify" || (client === "Claude" && tool === "PLAUD");

export type Kind = "system" | "caption" | "mcp" | "report" | "client" | "services" | "layer" | "director" | "role";
export type Point = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  kind: Kind;
  title: string;
  sub?: string;
};
export type Connection = {
  from: string;
  to: string;
  style: "live" | "off" | "next" | "native" | "trial" | "standard" | "via" | "sync" | "restricted" | "proposed";
  direction: "right" | "up" | "down" | "left";
};
export const requests = [...config.systems.filter((s) => s.access === "not_connected").map((s) => s.id), "soundcloud"];
const direct = config.systems.filter((s) => !s.onPrem && s.access !== "via_mcleod" && s.access !== "not_connected");

export function architecture(proposed: boolean) {
  const nodes: Point[] = [];
  const links: Connection[] = [];
  const add = (
    id: string,
    kind: Kind,
    title: string,
    x: number,
    y: number,
    width: number,
    height: number,
    sub?: string,
  ) => nodes.push({ id, kind, title, x, y, width, height, sub });
  const caption = (id: string, title: string, x: number, y: number, width: number) =>
    add(id, "caption", title, x, y, width, 24);
  const link = (
    from: string,
    to: string,
    style: Connection["style"] = "standard",
    direction: Connection["direction"] = "right",
  ) => links.push({ from, to, style, direction });
  const source = (id: string, x: number, y: number, width = 182) =>
    add(id, "system", systemById(id)?.name ?? "SoundCloud", x, y, width, 46);

  caption("viaTitle", "Indirect & local", 0, 0, 190);
  caption("sourceTitle", "Source systems", 236, 0, 220);
  source("pcmiler", 0, 32);
  source("xpertfuel", 0, 86);
  link("pcmiler", "mcleod", "via");
  link("xpertfuel", "mcleod", "via");
  add("sync", "report", "Fuel compliance", 0, 151, 182, 46, "Scheduled SQL sync");
  source("onprem_sql", 0, 216);
  add("hr", "report", "Payroll report", 0, 281, 182, 46, "Local HR table");
  link("xpertfuel", "sync", "sync", "down");
  link("sync", "onprem_sql", "sync", "down");
  link("hr", "onprem_sql", "sync", "up");
  link("contpaqi", "hr", "sync", "left");

  caption("requestsTitle", "Requested", 0, 350, 185);
  requests.forEach((id, i) => source(id, 0, 382 + i * 53));
  direct.forEach((s, i) => {
    source(s.id, 236, 32 + i * 51, 214);
    link(s.id, "mcp", s.access === "write_restricted" ? "restricted" : "standard");
  });
  add("mcp", "mcp", "MCP Server", 531, proposed ? 148 : 284, 161, 95, "Shared access");

  if (!proposed) {
    caption("clientTitle", "AI clients", 760, 0, 164);
    caption("toolsTitle", "Desktop tools", 980, 0, 266);
    const starts = [32, 200, 368, 512];
    const heights = [154, 154, 130, 125];
    clients.forEach((c, i) => {
      const y = starts[i],
        h = heights[i];
      add(c.name, "client", c.name, 760, y + h / 2 - 35, 166, 70);
      add("tools-" + c.name, "services", c.name, 980, y, 270, h);
      link("mcp", c.name);
      link(c.name, "tools-" + c.name);
    });
  } else {
    caption("proposalTitle", "Proposed layers", 525, 0, 210);
    caption("roleTitle", "Leadership", 767, 0, 184);
    caption("departmentTitle", "Departments", 1017, 0, 230);
    add("data", "layer", "Data layer", 522, 292, 180, 70, "Shared KPI rules");
    add("gateway", "layer", "Gateway", 522, 411, 180, 70, "Role checks & audit");
    add("ceo", "layer", config.ceoAgent.name, 772, 411, 177, 70, "Executive brief");
    add("p-owner", "role", "Owner", 772, 292, 177, 70, "CEO access");
    add("p-leaders", "role", "VP Operations", 772, 45, 177, 70, "Operations access");
    link("mcp", "data", "proposed", "down");
    link("data", "gateway", "proposed", "down");
    link("gateway", "ceo", "proposed");
    link("ceo", "p-owner", "proposed", "up");
    config.directors.forEach((d, i) => {
      add("d-" + d.slug, "director", d.name, 1017, 45 + i * 101, 232, 70, d.agents.length + " agents");
      link("ceo", "d-" + d.slug, "proposed");
    });
    link("p-leaders", "d-operations", "proposed");
  }
  return { nodes, links };
}

export function matchesStatus(id: string, filter: BadgeKind | "", january: boolean) {
  if (!filter) return true;
  if (filter === "Requested") return requests.includes(id);
  if (filter === "Proposed") return ["data", "gateway", "ceo"].includes(id);
  const system = systemById(id);
  return system ? badgesOf(system, january).includes(filter) : false;
}

export const focusChoices = [
  ["all", "Whole map"],
  ["sources", "Source systems"],
  ["usage", "Clients & tools"],
  ["requested", "Requests"],
  ["fuel", "Fuel compliance"],
  ["payroll", "Payroll"],
  ["customs", "eManifest"],
];
export function spotlight(id: string, nodes: Point[], proposed: boolean) {
  const all = nodes.map((n) => n.id);
  if (id === "all") return new Set(all);
  if (id === "sources")
    return new Set(
      nodes.filter((n) => ["report", "system", "mcp"].includes(n.kind) && !requests.includes(n.id)).map((n) => n.id),
    );
  if (id === "usage")
    return new Set(nodes.filter((n) => !["report", "system", "caption"].includes(n.kind)).map((n) => n.id));
  if (id === "requested" || requests.includes(id)) return new Set(requests);
  const focus = id === "fuel" ? "xpertfuel" : id === "payroll" ? "contpaqi" : id === "customs" ? "borderconnect" : id;
  const path = new Set(["mcp", focus]);
  if (["xpertfuel", "pcmiler", "mcleod"].includes(focus)) path.add("mcleod");
  if (["mcleod", "pcmiler"].includes(focus)) path.add("pcmiler");
  if (["mcleod", "xpertfuel", "sync", "onprem_sql"].includes(focus)) {
    ["xpertfuel", "mcleod", "sync", "onprem_sql"].forEach((x) => path.add(x));
  }
  if (["hr", "contpaqi", "onprem_sql"].includes(focus)) ["hr", "contpaqi", "onprem_sql"].forEach((x) => path.add(x));
  if (clients.some((c) => c.name === focus)) {
    path.add("tools-" + focus);
  } else if (proposed) {
    ["gateway", "data", "ceo", "p-owner"].forEach((x) => path.add(x));
    const dirs = systemById(focus)?.directors ?? [];
    dirs.forEach((d) => path.add("d-" + d));
  }
  return path;
}

// The original slide lists SoundCloud under new requests. It has no catalog
// entry or tool and must never inflate the simulated system count.
const soundCloud: SystemConfig = {
  id: "soundcloud",
  name: "SoundCloud",
  category: "Requested",
  categoryConfirmed: true,
  access: "not_connected",
  badges: ["Requested"],
  kpis: [],
  directors: [],
  holds: "The supplied diagram lists SoundCloud as a request. No operational use or connector has been confirmed.",
};
export const findSource = (id: string) => (id === "soundcloud" ? soundCloud : systemById(id));

export function sourcePath(id: string) {
  const system = findSource(id);
  if (!system || system.access === "not_connected") return [];
  if (id === "contpaqi") return [system.name, "Local HR table", "On-prem SQL"];
  if (id === "onprem_sql") return ["Xpert Fuel", "Scheduled report", "On-prem SQL"];
  if (system.access === "via_mcleod") return [system.name, "McLeod", "MCP Server"];
  if (id === "borderconnect") return [system.name, "MCP Server", "Review before writes"];
  return [system.name, "MCP Server", "Desktop clients"];
}

/** Keep one readable branch on portrait screens. All routes come from the same
 * graph. Choosing Whole map restores the unabridged, pannable drawing. */
export function phoneBranch(source: string, client: string) {
  const original = architecture(false);
  const nodes: Point[] = [];
  const links: Connection[] = [];
  const put = (id: string, x: number, y: number, width: number, height: number) => {
    const item = original.nodes.find((n) => n.id === id);
    if (item) nodes.push({ ...item, x, y, width, height });
  };
  const down = (from: string, to: string, style: Connection["style"] = "standard") =>
    links.push({ from, to, style, direction: "down" });
  if (requests.includes(source) || source === "requested") {
    requests.forEach((id, i) => put(id, 0, i * 68, 215, 56));
    return { nodes, links };
  }
  if (["sync", "hr", "onprem_sql"].includes(source)) {
    const route = ["xpertfuel", "sync", "onprem_sql", "hr", "contpaqi"];
    route.forEach((id, i) => put(id, 0, 82 * i, 215, 54));
    for (const link of original.links.filter((l) => route.includes(l.from) && route.includes(l.to))) {
      links.push({ ...link, direction: route.indexOf(link.from) < route.indexOf(link.to) ? "down" : "up" });
    }
    return { nodes, links };
  }
  const indirect = findSource(source)?.access === "via_mcleod";
  if (indirect) {
    put(source, 0, 0, 148, 53);
    put("mcleod", 173, 0, 148, 53);
    links.push({ from: source, to: "mcleod", style: "via", direction: "right" });
  } else put(source, 53, 0, 215, 53);
  put("mcp", 65, 77, 191, 59);
  down(indirect ? "mcleod" : source, "mcp", source === "borderconnect" ? "restricted" : "standard");
  clients.forEach((c, i) => {
    put(c.name, i * 82, 173, 75, 63);
    down("mcp", c.name);
  });
  put("tools-" + client, 25, 267, 271, 143);
  down(client, "tools-" + client);
  return { nodes, links };
}
