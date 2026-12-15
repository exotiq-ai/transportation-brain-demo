"use client";
import { ArrowUpRight, ChevronDown, FileSearch, Route, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { ApprovalCard } from "@/components/approvals/ApprovalCard";
import { SystemChip } from "@/components/shared/bits";
import { Button, Skeleton } from "@/components/ui";
import { config } from "@/lib/config";
import { loadDiesel, loadExceptions, loadReturns } from "@/lib/dispatch";
import { num, signed, usd, usd2 } from "@/lib/format";
import type { CostBreakdown, HubPoint, LaneView } from "@/lib/kpi/derive";
import { dieselImpact, returnExposure } from "@/lib/kpi/dispatch";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useSession } from "@/lib/store/session";
import { formatDateTime, formatWeekday } from "@/lib/time";
import { useData } from "@/lib/useData";
import { cn } from "@/lib/utils";
import styles from "./Dispatch.module.css";

export function UnitLink({ unit }: { unit: string }) {
  return (
    <Link href={`/fleet?unit=${unit}`} aria-label={`Track unit ${unit}`} className="inline-flex items-center gap-0.5 font-mono font-semibold text-accent hover:underline">
      {unit}<ArrowUpRight className="h-3 w-3" aria-hidden />
    </Link>
  );
}

export function ReturnPlan({ hub, lanes, onOpen }: { hub: HubPoint; lanes: LaneView[]; onOpen: (lane: LaneView) => void }) {
  const { data } = useData(`returns:${hub.hubId}`, (role) => loadReturns(role, hub.hubId));
  const approval = useApprovalsStore((s) => s.approvals.find((a) => a.seeded && a.toolId === "mcleod.reassignLoad"));
  const openTrace = useSession((s) => s.openTrace);
  const [expanded, setExpanded] = useState(false);
  if (!data) return <Skeleton className="h-28" />;
  const ids = (approval?.args as { loadIds?: string[] } | undefined)?.loadIds ?? [];
  const risk = returnExposure(data.loads, ids);
  const { change } = data;
  if (!risk.atRisk.length || !approval) return null;
  const day = formatWeekday(risk.atRisk[0].pickupAt);
  const pending = approval.status === "pending";
  const label = pending ? "Review plan" : approval.status === "approved" ? "Approved" : approval.status === "rejected" ? "Rejected" : "Changes requested";
  return (
    <div className="overflow-hidden rounded-xl border border-line" data-testid="return-plan">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 bg-panel-2 p-4">
        <div className="min-w-52 flex-1">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink"><Route className="size-4 text-accent" />{hub.hub} · {day} backhauls</h3>
          <p className="mt-1 text-xs leading-relaxed text-ink-2">
            {change && <>{change.customer} moved pickups to {change.newPickupDay}. </>}
            The proposed swap covers {risk.proposed.length} of {risk.atRisk.length} loads at risk of returning empty.
          </p>
        </div>
        <div className="min-w-40">
          <div className="flex items-baseline gap-2">
            <span className="text-xl font-semibold tracking-tight text-ink">{usd(risk.value)}</span>
            <span className="text-xs text-muted">potential savings</span>
          </div>
          <div className="mt-1 flex h-1.5 overflow-hidden rounded-full bg-line">
            <div className="bg-accent" style={{ width: `${risk.coverage}%` }} />
          </div>
          <p className="mt-1.5 text-[11px] text-muted">{num(risk.saved)} of {num(risk.exposed)} empty mi avoided</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => approval.traceId && openTrace(approval.traceId)} variant="ghost" size="sm"><FileSearch size={14} />Evidence</Button>
          <Button onClick={() => setExpanded(!expanded)} variant={pending ? "primary" : "outline"} aria-expanded={expanded} data-testid="review-return">
            {expanded ? "Hide details" : label} <ChevronDown className={cn("size-4 motion-safe:transition-transform", expanded && "rotate-180")} />
          </Button>
        </div>
      </div>
      {expanded && (
        <div className={cn(styles.panel, "border-t border-line p-4")}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold">Proposed reassignments</h4>
            <div className="flex gap-1"><SystemChip id="mcleod" /><SystemChip id="pcmiler" /></div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="text-muted">
                <tr>{["Load", "Pickup · ET", "Current unit", "Destination", "Return miles", "Plan"].map((h) => <th key={h} className="px-2 py-1 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody>{risk.atRisk.map((l) => {
                const lane = lanes.find((v) => v.laneId === l.laneId);
                const selected = ids.includes(l.id);
                return (
                  <tr key={l.id} className={cn("border-t border-line", selected && "bg-accent-soft/60")}>
                    <td className="p-2 font-mono font-medium">{l.id}</td>
                    <td className="p-2">{formatDateTime(l.pickupAt)}</td>
                    <td className="p-2"><UnitLink unit={l.unit} /></td>
                    <td className="p-2">{lane ? <button onClick={() => onOpen(lane)} className="font-medium text-accent hover:underline">{l.destination}</button> : l.destination}</td>
                    <td className="p-2">{num(l.emptyMiles)} mi</td>
                    <td className={cn("p-2 font-medium", selected ? "text-accent" : "text-muted")}>{selected ? "Swap proposed" : "Uncovered"}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
          <p className="mt-2 mb-4 text-xs text-muted">Another {num(risk.remaining)} empty miles remain. Estimates assume matching return freight and {usd2(config.kpis.costPerMile.baseline)} per empty mile. Dispatch must confirm each match.</p>
          <ul><ApprovalCard a={approval} /></ul>
        </div>
      )}
    </div>
  );
}

export function DieselPanel({ mtd }: { mtd: CostBreakdown }) {
  const { data } = useData("ops-diesel", loadDiesel);
  const [change, setChange] = useState(0);
  const model = dieselImpact(mtd, change);
  const baseline = config.kpis.costPerMile.baseline;
  if (!data) return <Skeleton className="h-48" />;
  return (
    <div className="rounded-xl border border-line bg-panel-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><SlidersHorizontal className="size-4 text-accent" />Diesel price scenario</h3>
        <div className="flex flex-wrap items-center gap-1">
          <SystemChip id="eia" /><SystemChip id="wex" /><SystemChip id="xpertfuel" />
        </div>
      </div>
      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <label htmlFor="diesel-change" className="font-medium">Price change per gallon</label>
            <span className="font-semibold">{signed(change, 0, "¢")}</span>
          </div>
          <input id="diesel-change" type="range" className={cn(styles.slider, "mt-3")} style={{ "--fill": `${change + 50}%` } as CSSProperties} value={change}
            aria-valuetext={`${signed(change, 0, " cents per gallon")}`} min={-50} max={50} step={1} onChange={(e) => setChange(e.target.valueAsNumber)} />
          <div className="flex justify-between text-[11px] text-muted"><span>−50¢</span><span>0¢</span><span>+50¢</span></div>
          <div className="mt-2 flex items-center gap-2">
            <Button size="sm" onClick={() => setChange(model.toBaseline)} disabled={Math.abs(model.toBaseline) > 50}>Match {usd2(baseline)} baseline</Button>
            <Button size="sm" variant="ghost" disabled={!change} onClick={() => setChange(0)}>Reset</Button>
          </div>
        </div>
        <div>
          <div className="grid grid-cols-2 gap-3" aria-live="polite">
            <div>
              <div className="text-xs text-muted">Cost per mile</div>
              <div className="mt-1 text-2xl font-semibold tracking-tight">{usd(model.cpm, 3)}</div>
            </div>
            <div>
              <div className="text-xs text-muted">Change at current miles</div>
              <div className={cn("mt-1 text-2xl font-semibold tracking-tight", change > 0 && "text-warn", change < 0 && "text-good")}>{change > 0 && "+"}{usd(model.totalChange)}</div>
            </div>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-ink-2">Uses {num(mtd.miles)} miles month to date at {config.fleet.milesPerGallon} mpg. Assumes the full price change reaches the fleet.</p>
        </div>
      </div>
      <p className="mt-4 border-t border-line pt-3 text-xs text-ink-2">
        Last 7 days · WEX average <b>{usd2(data.paid)}</b>/gal · National benchmark <b>{usd2(data.benchmark)}</b>/gal · Fuel plan compliance <b>{data.compliance}%</b>
      </p>
    </div>
  );
}

export function LateLoads() {
  const { data } = useData("ops-late", loadExceptions);
  const [tier, setTier] = useState("");
  if (!data) return <Skeleton className="h-40" />;
  const rows = data.filter((l) => !tier || l.customerTier === tier);
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">In transit · {rows.length} behind schedule</h3>
        <select aria-label="Customer tier" className="h-8 rounded-md border border-line-strong bg-panel px-2 text-xs" value={tier} onChange={(e) => setTier(e.target.value)}>
          <option value="">All customers</option><option value="premium">Premium</option><option value="standard">Standard</option>
        </select>
      </div>
      <div className="max-h-80 overflow-auto rounded-lg border border-line">
        <table className="w-full text-left text-xs whitespace-nowrap">
          <thead className="sticky top-0 bg-panel-2 text-muted">
            <tr>{["Load", "Unit", "Route", "Customer", "Tier", "ETA · ET"].map((h) => <th className="px-3 py-2 font-medium" key={h}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((l) => (
              <tr key={l.id} className="border-t border-line hover:bg-panel-2">
                <td className="px-3 py-2 font-mono">{l.id}</td>
                <td className="px-3 py-2"><UnitLink unit={l.unit} /></td>
                <td className="px-3 py-2">{l.lane}</td>
                <td className="px-3 py-2">{l.customer}</td>
                <td className="px-3 py-2 capitalize">{l.customerTier}</td>
                <td className="px-3 py-2 font-medium text-warn">{formatDateTime(l.deliverAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="p-5 text-center text-sm text-muted">No delays for these customers.</p>}
      </div>
    </div>
  );
}
