import { describe, expect, it } from "vitest";
import {
  bySource,
  currentRequests,
  december,
  decemberClients,
  decemberFocus,
  decemberPhone,
  groupFor,
  inventory,
  pilotIds,
} from "@/components/systems/december";
import { config } from "@/lib/config";
import {
  architecture,
  clients,
  dashedTool,
  findSource,
  matchesStatus,
  phoneBranch,
  requests,
  spotlight,
} from "@/components/systems/architecture";
import { marks } from "@/components/systems/brandAssets";

describe("supplied system diagram", () => {
  const original = architecture(false);
  it("accounts for each source once, including the unmodeled SoundCloud request", () => {
    const systems = original.nodes.filter((n) => n.kind === "system");
    expect(systems.map((n) => n.title).sort()).toEqual(
      [
        "Samsara",
        "McLeod",
        "TMT",
        "PC Miler",
        "Xpert Fuel",
        "LiteCheck",
        "GMTransport",
        "DOE (eia)",
        "FMCSA",
        "DAT",
        "WEX",
        "PrePass",
        "CONTPAQ i",
        "BorderConnect",
        "On-prem SQL",
        "Argus TPS",
        "Ryder LMS",
        "Cargado",
        "hotelengine",
        "SoundCloud",
      ].sort(),
    );
    expect(requests).toHaveLength(5);
    for (const id of requests) {
      expect(findSource(id)?.access).toBe("not_connected");
      expect(original.links.some((l) => l.from === id || l.to === id)).toBe(false);
    }
    expect(config.systems.some((s) => s.id === "soundcloud")).toBe(false);
  });

  it("preserves both indirect paths and the local payroll and compliance reports", () => {
    const links = original.links.map((l) => l.from + ">" + l.to);
    expect(links).toEqual(
      expect.arrayContaining([
        "pcmiler>mcleod",
        "xpertfuel>mcleod",
        "xpertfuel>sync",
        "sync>onprem_sql",
        "contpaqi>hr",
        "hr>onprem_sql",
        "mcleod>mcp",
        "borderconnect>mcp",
      ]),
    );
    expect(links).not.toContain("xpertfuel>mcp");
    expect(original.links.find((l) => l.from === "borderconnect")?.style).toBe("restricted");
    expect(matchesStatus("mcleod", "Upgrade in January", false)).toBe(true);
    expect(matchesStatus("tmt", "Upgrade in January", true)).toBe(false);
    expect([...spotlight("fuel", original.nodes, false)].sort()).toEqual(
      ["xpertfuel", "sync", "mcleod", "onprem_sql", "mcp"].sort(),
    );
  });

  it("keeps the four client branches distinct and packages all 38 supplied brand marks offline", () => {
    expect(clients.map((c) => c.name)).toEqual(["Claude", "ChatGPT", "Perplexity", "Grok"]);
    expect(clients[0].tools).toEqual(["Box", "Chrome", "GoDaddy", "ZoomInfo", "PLAUD", "Spotify"]);
    expect(clients[1].tools).toEqual(["Box", "ZoomInfo", "PLAUD", "RingCentral", "Spotify"]);
    expect(clients[2].office).toEqual(["Outlook", "SharePoint"]);
    expect(clients[3].tools).toHaveLength(0);
    expect(clients[1].office).not.toContain("Word");
    expect(clients[3].office).toHaveLength(6);
    expect(dashedTool("Claude", "PLAUD")).toBe(true);
    expect(dashedTool("ChatGPT", "PLAUD")).toBe(false);
    const branded = new Set([
      "mcp",
      "Microsoft 365",
      ...original.nodes.filter((n) => n.kind === "system" && n.id !== "argus").map((n) => n.id),
      ...clients.flatMap((c) => [c.name, ...c.tools, ...c.office]),
    ]);
    expect(branded.size).toBe(38);
    expect(Object.keys(marks).sort()).toEqual([...branded].sort());
    for (const uri of Object.values(marks))
      expect(uri).toMatch(/^data:image\/(?:svg\+xml|png);base64,[a-zA-Z0-9+/]+=*$/);
  });

  it("renders a legible portrait path for every connection without promoting requests", () => {
    for (const system of config.systems) {
      const { nodes, links } = phoneBranch(system.id, "Claude");
      const ids = nodes.map((n) => n.id);
      expect(ids).toContain(system.id);
      if (system.access === "not_connected") {
        expect(links).toHaveLength(0);
        expect(ids).not.toContain("mcp");
      }
      for (const l of links) {
        expect(ids).toContain(l.to);
        expect(ids).toContain(l.from);
        expect(original.links.some((x) => x.from === l.from && x.to === l.to)).toBe(true);
      }
    }
    expect(phoneBranch("xpertfuel", "ChatGPT").nodes.map((n) => n.id)).toContain("tools-ChatGPT");
  });

  it.each([false, true])("routes all links to present, non-overlapping nodes, proposed=%s", (proposed) => {
    const { nodes, links } = architecture(proposed);
    expect(nodes.filter((n) => n.kind === "director")).toHaveLength(proposed ? config.directors.length : 0);
    expect(nodes.filter((n) => n.kind === "client")).toHaveLength(proposed ? 0 : 4);
    expect(new Set(nodes.map((n) => n.id)).size).toBe(nodes.length);
    for (const l of links) {
      expect(nodes.some((n) => n.id === l.from)).toBe(true);
      expect(nodes.some((n) => n.id === l.to)).toBe(true);
    }
    for (const [index, n] of nodes.entries()) {
      const collisions = nodes
        .slice(index + 1)
        .filter((o) => n.x + n.width > o.x && n.x < o.x + o.width && n.y + n.height > o.y && n.y < o.y + o.height);
      expect(collisions, n.id).toEqual([]);
    }
  });
});

describe("December 10 connection map", () => {
  const current = december();
  it("counts direct entries separately from secondary reads, requests and omissions", () => {
    expect(groupFor("production")).toHaveLength(11);
    expect(
      groupFor("production")
        .map((s) => s.id)
        .sort(),
    ).toEqual(
      current.links
        .filter((l) => l.style === "live" && l.to === "mcp")
        .map((l) => l.from)
        .sort(),
    );
    expect(bySource["mcleod-finance"]?.permission).toBe("Admin");
    expect(bySource.meraki?.permission).toBe("Admin");
    expect(bySource.contpaqi?.permission).toBe("Payroll");
    expect(bySource.tmt?.stage).toBe("production");
    expect(groupFor("next").map((s) => s.id)).toEqual(["xpertfuel", "tmt-sql", "onprem_sql"]);
    expect(groupFor("off").map((s) => s.id)).toEqual(["dat", "prepass"]);
    expect(current.links.filter((l) => l.from === "pcmiler").map((l) => l.to)).toEqual(["mcleod"]);
    expect(currentRequests).toEqual(["argus", "ryder", "cargado"]);
    for (const s of groupFor("omitted")) expect(current.nodes.find((n) => n.id === s.id)).toBeUndefined();
  });
  it("separates three external clients and one trial from the future internal route", () => {
    expect(decemberClients.filter((c) => c.connected).map((c) => c.name)).toEqual(["Claude", "ChatGPT", "Perplexity"]);
    for (const c of decemberClients) {
      expect(current.links.filter((l) => l.to === c.name)).toMatchObject([
        { from: "cloudflare", style: c.connected ? "native" : "trial" },
      ]);
      expect(current.links.find((l) => l.to === "tools-" + c.name)?.from).toBe(c.name);
    }
    expect(current.links.filter((l) => l.to === "internal")).toMatchObject([{ from: "mcp", style: "next" }]);
    const proposed = december(true);
    const focus = [...decemberFocus("pilot", proposed.nodes, true)];
    expect(focus).toEqual(expect.arrayContaining([...pilotIds, "mcp", "internal", "ceo", "p-leaders"]));
    expect(proposed.nodes.map((n) => n.id)).not.toContain("cloudflare");
  });
  it.each([false, true])(
    "renders a navigable non-overlapping graph and faithful phone branches (proposed %s)",
    (proposed) => {
      const { nodes, links } = december(proposed);
      const ids = nodes.map((n) => n.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const [index, n] of nodes.entries()) {
        expect(
          nodes
            .slice(index + 1)
            .filter((o) => n.x + n.width > o.x && n.x < o.x + o.width && n.y + n.height > o.y && n.y < o.y + o.height),
          n.id,
        ).toEqual([]);
      }
      for (const l of links) {
        expect(ids).toContain(l.from);
        expect(ids).toContain(l.to);
        expect(currentRequests).not.toContain(l.from);
        expect(currentRequests).not.toContain(l.to);
      }
      for (const s of inventory.filter((s) => s.stage !== "omitted")) {
        for (const to of ["Claude", "internal"]) {
          const branch = decemberPhone(s.id, to, proposed);
          const keys = branch.nodes.map((n) => n.id);
          expect(keys).toContain(s.id);
          if (s.stage === "request") expect(branch.links).toHaveLength(0);
          if (s.stage === "off" || s.stage === "next") expect(keys).toEqual([s.id, "mcp"]);
          for (const edge of branch.links) {
            expect(keys).toContain(edge.from);
            expect(keys).toContain(edge.to);
            expect(links.some((l) => l.from === edge.from && l.to === edge.to)).toBe(true);
          }
        }
      }
    },
  );
});
