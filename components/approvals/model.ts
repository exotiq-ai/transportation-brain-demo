import { actorName, config, directorBySlug, systemById } from "@/lib/config";
import { num, pct, usd, usd2 } from "@/lib/format";
import { emptyMileCost, sum } from "@/lib/kpi";
import { fourWeekPeriods, quoteBasis, quoteImpact } from "@/lib/kpi/linehaul";
import { visibleTo } from "@/lib/permissions";
import { formatDate, formatDateTime, formatTime } from "@/lib/time";
import type { FuelResult, LaneSummaryRow, LoadRow, ManifestRow, VehiclePosition } from "@/lib/tools/catalog";
import { getTool } from "@/lib/tools/registry";
import type { Role } from "@/lib/tools/types";
import type { Approval, Trace } from "@/lib/types";

export const decisions = {
  pending: "Pending", approved: "Approved", rejected: "Rejected", changes_requested: "Changes requested",
};
export const riskLabel = { high: "High", medium: "Medium", low: "Low" };
const riskOrder = { high: 0, medium: 1, low: 2 };

type Quote = { laneId: string; lane: string; currentRate: number; proposedRate: number };
interface Proposal {
  loadIds?: string[]; plan?: string; loadId?: string; changes?: Quote[]; crossing?: string;
  cardId?: string; unit?: string; note?: string; eta?: string; weekStart?: string; recipient?: string;
  sources?: { hub: string; loads: number }[]; returnUnits?: string[];
}
interface Evidence {
  heading: string; lines: { name: string; sub?: string; value: string }[];
  note?: string;
}

export interface Request {
  a: Approval;
  title: string;
  detail: string;
  impact: string;
  context: string;
  owner: string;
  source: string;
  department: string;
  caution: string;
  evidence?: Evidence;
  link?: { label: string; href: string };
  traceId?: string;
}

function source<T>(trace: Trace | undefined, toolId: string): T | undefined {
  return trace?.calls.find(c => c.toolId === toolId && (c.status === "ok" || c.status === "degraded"))?.data as T | undefined;
}

const direction = (lane: string) => lane.replace(" to ", " → ");
const money = (amount: number) => `${amount > 0 ? "+" : ""}${usd(amount)}`;

/** Only use records captured with this proposal. A later dashboard refresh must not change its evidence. */
function present(a: Approval, trace?: Trace): Request {
  const p = (a.args ?? {}) as Proposal;
  const request: Request = {
    a, title: a.title, detail: a.change, impact: "Review request", context: a.rationale,
    owner: actorName(a.agentId), traceId: trace?.id,
    source: a.system ? systemById(a.system)?.name ?? a.system : "Hub manager",
    department: a.directorSlug === "pricing" ? "Pricing" : directorBySlug(a.directorSlug)?.name ?? a.directorSlug,
    caution: "Check the proposed change and source records before deciding.",
  };
  if (a.toolId === "mcleod.reassignLoad" && p.loadIds?.length) {
    const planned = trace?.calls.find(call => call.toolId === "mcleod.getLoads" &&
      (call.args as {status?: string})?.status === "planned")?.data as { loads: LoadRow[] } | undefined;
    const loads = planned?.loads.filter(l => p.loadIds!.includes(l.id)) ?? [];
    const complete = loads.length === p.loadIds.length;
    const miles = sum(loads, l => l.loadedMiles);
    return {
      ...request, detail: p.loadIds.join(" · "),
      impact: complete ? `${usd(emptyMileCost(miles))} est. savings` : `${p.loadIds.length} return loads`,
      context: complete ? `${num(miles)} empty mi avoided` : "Return freight",
      caution: "Dispatch must confirm return freight and pickup windows before moving the loads.",
      evidence: complete ? {
        heading: "Proposed backhauls",
        lines: loads.map(l => ({ name: `${l.id} · Unit ${l.unit}`, sub: `${direction(l.lane)} · ${formatDateTime(l.pickupAt)}`, value: `${num(l.loadedMiles)} mi` })),
        note: `Estimate uses ${usd2(config.kpis.costPerMile.baseline)} per empty mile.`,
      } : undefined,
      link: { label: "Dispatch plan", href: "/directors/operations" },
    };
  }
  if (a.toolId === "mcleod.proposeRateChange" && p.changes?.length) {
    const quotes = p.changes;
    const rows = source<{ rows: LaneSummaryRow[] }>(trace, "mcleod.getLaneSummary")?.rows ?? [];
    const terms = quoteImpact(quoteBasis(rows), quotes, a.retainedPct);
    const miles = quotes.map(q => sum(rows.filter(r => r.laneId === q.laneId), r => r.loadedMiles));
    // User-generated scenarios already include volume loss. Preserve those amounts
    // instead of projecting every request at 100% retention.
    const annualColumn = trace?.table?.columns.indexOf("Annual change") ?? -1;
    const projected = quotes.map((q, i) => {
      if (annualColumn === -1) return miles[i] ? (q.proposedRate - q.currentRate) * miles[i] * fourWeekPeriods : NaN;
      const amount = trace?.table?.rows.find(row => row[0] === q.lane)?.[annualColumn];
      return amount === undefined ? NaN : Number(String(amount).replace(/[$,]/g, ""));
    });
    const delta = sum(projected, n => n);
    const precise = Number.isFinite(delta);
    return {
      ...request, title: `Reprice ${quotes.length} contract lane${quotes.length === 1 ? "" : "s"}`,
      detail: quotes.length === 2 && quotes[0].lane.split(" to ").reverse().join(" to ") === quotes[1].lane
        ? quotes[0].lane.replace(" to ", " ↔ ") : quotes.map(q => direction(q.lane)).join(" · "),
      impact: precise ? `${money(delta)} / yr` : `${quotes.length} rate changes`,
      context: precise ? "Est. linehaul revenue" : "Quoted per loaded mile",
      caution: "Higher quotes can reduce bookings. Review the volume assumption before changing contract rates.",
      evidence: {
        heading: "Contract → proposed rate",
        lines: quotes.map((q, i) => ({
          name: direction(q.lane), sub: `${usd2(q.currentRate)} → ${usd2(q.proposedRate)} / loaded mi`,
          value: precise ? `${money(projected[i])} / yr` : "",
        })),
        note: terms
          ? `At ${a.retainedPct ?? 100}% of current volume. Revenue breaks even at ${pct(terms.retention)} retention. This estimate excludes costs.`
          : "Check retained volume and quoted miles before deciding.",
      },
      link: { label: "Pricing model", href: "/directors/pricing" },
    };
  }
  if (a.toolId === "borderconnect.submitManifest" && p.loadId) {
    const manifest = source<{ manifests: ManifestRow[] }>(trace, "borderconnect.getManifestStatus")?.manifests.find(m => m.loadId === p.loadId);
    return {
      ...request, title: `File eManifest · ${p.loadId}`, detail: manifest ? `Unit ${manifest.unit} · ${manifest.customer}` : p.crossing ?? a.title,
      impact: p.crossing ?? manifest?.crossing ?? "Customs filing", context: "Before border arrival",
      caution: "Release requires human review. Verify the load, tractor and crossing against the filing draft.",
      evidence: manifest ? {
        heading: "BorderConnect draft",
        lines: [
          { name: manifest.loadId, sub: manifest.customer, value: `Unit ${manifest.unit}` },
          { name: direction(manifest.lane), sub: `Updated ${formatDateTime(manifest.updatedAt)}`, value: manifest.status.replaceAll("_", " ") },
        ],
      } : undefined,
      link: { label: "Filing packet", href: `/directors/crossborder?load=${encodeURIComponent(p.loadId)}` },
    };
  }
  if (!a.toolId && p.cardId) {
    const fuel = source<FuelResult>(trace, "wex.getFuelTransactions");
    const flag = fuel?.flags.find(f => f.cardId === p.cardId);
    const vehicle = source<{ vehicles: VehiclePosition[] }>(trace, "samsara.getVehicleLocations")?.vehicles.find(v => v.unit === p.unit);
    return {
      ...request, title: `Review fuel card ${p.cardId}`, detail: `Unit ${p.unit} · Hub manager`,
      impact: flag ? `2 fills in ${flag.minutesApart} min` : "Receipt check", context: "Card stays active",
      caution: "Two fills can have a valid explanation. Verify the receipts with the hub manager before drawing a conclusion.",
      evidence: flag ? {
        heading: "WEX fuel transactions",
        lines: flag.txnIds.map((id, i) => {
          const purchase = fuel?.transactions.find(t => t.id === id);
          return { name: flag.locations[i], sub: `${formatTime(flag.at[i])} · ${id}`, value: purchase
            ? `${num(purchase.gallons, 1)} gal · ${usd2(purchase.gallons * purchase.pricePerGallon)}` : `${num(flag.gallons[i], 1)} gal` };
        }),
        note: vehicle ? `Samsara placed unit ${vehicle.unit} in ${vehicle.location} at the time of the second purchase.` : undefined,
      } : undefined,
      link: { label: "Fuel activity", href: `/directors/finance?unit=${encodeURIComponent(p.unit ?? "")}` },
    };
  }
  if (a.toolId === "mcleod.requestCheckIn" && p.unit) {
    const row = source<{ loads: LoadRow[] }>(trace, "mcleod.getLoads")?.loads.find(l => l.id === p.loadId);
    const vehicle = source<{ vehicles: VehiclePosition[] }>(trace, "samsara.getVehicleLocations")?.vehicles.find(v => v.unit === p.unit);
    return {
      ...request, title: `Verify ETA · Unit ${p.unit}`, detail: [p.loadId, row?.customer].filter(Boolean).join(" · "),
      impact: p.eta ?? "Confirm ETA", context: "Delivery window",
      caution: "Dispatch should confirm the appointment before revising the ETA.",
      evidence: { heading: "Dispatch note", lines: [{ name: p.note ?? a.change, sub: vehicle?.location, value: "" }] },
      link: { label: "Track unit", href: `/fleet?unit=${encodeURIComponent(p.unit)}` },
    };
  }
  if (a.toolId === "mcleod.proposeCapacityTransfer") {
    const active = trace?.table?.rows.find(r => r[0] === p.recipient);
    return {
      ...request, title: `Balance ${p.recipient} capacity`,
      detail: p.weekStart ? `Week of ${formatDate(p.weekStart + "T12:00:00Z")}` : a.title,
      impact: active ? `${active[2]} load slots` : a.title, context: active ? `${active[1]} → ${active[3]} coverage` : "Dispatch capacity",
      caution: "Confirm available driver hours. Count early shop returns only after maintenance clears each unit.",
      evidence: trace?.table ? {
        heading: "Projected coverage",
        lines: trace.table.rows.map(r => ({ name: String(r[0]), sub: `${r[1]} → ${r[3]}`, value: `${r[2]} slots` })),
        note: p.returnUnits?.length ? `Shop confirmation required for units ${p.returnUnits.join(", ")}.` : undefined,
      } : undefined,
      link: { label: "Capacity plan", href: "/directors/operations" },
    };
  }
  return request;
}

export function approvalRows(role: Role, approvals: Approval[], traces: Record<string, Trace>): Request[] {
  return visibleTo(role, approvals).map(a => {
    const trace = a.traceId ? traces[a.traceId] : undefined;
    const allowed = trace?.calls.every(c => c.status === "denied" || getTool(c.toolId)?.allowedRoles.includes(role));
    return present(a, allowed ? trace : undefined);
  });
}

export const columns = [
  { key: "request", name: "Request" },
  { key: "impact", name: "Impact" },
  { key: "department", name: "Department" },
  { key: "risk", name: "Risk" },
  { key: "time", name: "Requested" },
] as const;
export type Column = (typeof columns)[number]["key"];
export type Sort = { key: Column; desc: boolean };

export function cell(row: Request, key: Column) {
  switch (key) {
    case "request": return row.title;
    case "impact": return row.impact;
    case "department": return row.department;
    case "risk": return riskLabel[row.a.risk];
    case "time": return formatDateTime(row.a.createdAt);
  }
}

export function matchingRows(rows: Request[], query: string, department: string, risk: string, sort: Sort) {
  const terms = query.toLowerCase().trim().split(/\s+/);
  return rows.filter(r => {
    if (risk && r.a.risk !== risk || department && r.department !== department) return false;
    const text = [r.a.id, r.title, r.a.title, r.detail, r.impact, r.context, r.owner, r.source, r.department,
      r.a.risk, r.a.rationale, r.a.change, r.evidence?.lines.map(l => l.name).join(" ")].join(" ").toLowerCase();
    return terms.every(t => text.includes(t));
  }).sort((a, b) => {
    const result = sort.key === "risk" ? riskOrder[a.a.risk] - riskOrder[b.a.risk]
      : sort.key === "time" ? a.a.createdAt.localeCompare(b.a.createdAt)
      : cell(a, sort.key).localeCompare(cell(b, sort.key), "en", { numeric: true });
    return (sort.desc ? -result : result) || a.a.id.localeCompare(b.a.id);
  });
}

export type Point = { row: number; col: number };
export type Range = { anchor: Point; end: Point };
export function bounds(range: Range) {
  return {
    top: Math.min(range.anchor.row, range.end.row), bottom: Math.max(range.anchor.row, range.end.row),
    left: Math.min(range.anchor.col, range.end.col), right: Math.max(range.anchor.col, range.end.col),
  };
}

function safeField(value: string) {
  // A dispatch note can contain pasted text. Keep each value in one spreadsheet cell.
  const field = value.replace(/[\t\r\n]+/g, " ").trim();
  return /^[=+@-]/.test(field) ? "'" + field : field;
}

export function clipboardText(rows: Request[], range?: Range, fields: Column[] = columns.map(c => c.key)) {
  const tab = (fields: string[]) => fields.map(safeField).join("\t");
  if (range) {
    const { top, bottom, left, right } = bounds(range);
    return rows.slice(top, bottom + 1).map(r => tab(fields.slice(left, right + 1).map(key => cell(r, key)))).join("\n");
  }
  return [
    tab(["ID", "Request", "Details", "Impact", "Context", "Department", "Risk", "Requested", "By", "Destination", "Reason"]),
    ...rows.map(r => tab([r.a.id, r.title, r.detail, r.impact, r.context, r.department, riskLabel[r.a.risk],
      formatDateTime(r.a.createdAt), r.owner, r.source, r.a.rationale])),
  ].join("\n");
}
