"use client";

import { ArrowUpRight, Clock3, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { StatusBadge, SystemChip } from "@/components/shared/bits";
import { useCompact } from "@/components/shared/useCompact";
import { Button, Card, SectionTitle, SegTabs, Sheet } from "@/components/ui";
import { config, hubById } from "@/lib/config";
import { maintenanceDesk } from "@/lib/departmentSelectors";
import { num, pct, usd } from "@/lib/format";
import { tireScenario } from "@/lib/kpi/department";
import { calendarWeekStartDay, dayLabel, formatDate, formatDateTime } from "@/lib/time";
import { useData } from "@/lib/useData";
import { columns, Desk, DetailRow, field, filters, MapLink, Metrics, MobileRecords, Range, Row, type Props } from "./Common";

type View = Awaited<ReturnType<typeof maintenanceDesk>>["view"];

function WorkOrders({ view }: { view: View }) {
  const unit = useSearchParams().get("unit");
  const [query, setQuery] = useState(unit ?? "");
  const [status, setStatus] = useState("all");
  const [hub, setHub] = useState("");
  const compact = useCompact("(max-width: 1023px)");
  const [selected, select] = useState("");
  const [open, setOpen] = useState(false);
  const carry = new Set(view.carryover.map(w => w.id));
  const rows = view.workOrders.filter(w =>
    (!hub || w.hubId === hub) &&
    (status === "all" || (status === "down" && w.outOfService) || (status === "carry" && carry.has(w.id)) || w.status === status) &&
    [w.type, w.unit, w.id].join(" ").toLowerCase().includes(query.trim().toLowerCase())
  ).sort((a, b) => Number(carry.has(b.id)) - Number(carry.has(a.id)) || Number(b.outOfService) - Number(a.outOfService) || b.estCost - a.estCost);
  const order = rows.find(r => r.id === selected) ?? rows[0];
  const details = order && (
          <div id="work-order-detail" className="space-y-3 p-4 lg:mt-4 lg:rounded-lg lg:border lg:border-line lg:bg-panel-2 lg:p-3">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <h3 className="text-base font-semibold lg:text-[13px]">{order.id} · {order.type}</h3>
              <StatusBadge status={order.outOfService ? "watch" : "on_target"} label={order.outOfService ? "Out of service" : "Scheduled"} />
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted">
              <Clock3 size={13} />Opened {formatDate(order.openedAt)}
              <span>Expected return <strong className="font-medium text-ink">{order.expectedBackAt ? formatDateTime(order.expectedBackAt) : "Unconfirmed"}</strong></span>
            </div>
            {compact && <dl className="space-y-2 border-y border-line py-3">
              <DetailRow label="Hub">{hubById(order.hubId)?.name}</DetailRow>
              <DetailRow label="Estimated cost">{usd(order.estCost)}</DetailRow>
            </dl>}
            {carry.has(order.id) && <p className="text-sm text-ink-2 lg:text-xs">Exclude unit {order.unit} from the {hubById(order.hubId)?.name} roster at the start of {dayLabel(calendarWeekStartDay(1))}. Check the parts ETA before counting this truck.</p>}
            <div className="flex flex-wrap justify-between gap-2">
              <MapLink unit={order.unit} />
              <Link className="inline-flex min-h-11 items-center gap-1 text-sm lg:min-h-0 lg:text-xs font-semibold text-accent hover:underline" href="/directors/operations?tab=workforce#kpis">Workforce 105<ArrowUpRight size={13} /></Link>
            </div>
          </div>
  );
  const clear = () => { setHub(""); setStatus("all"); setQuery(""); select(""); };

  return (
    <Card className="min-w-0 overflow-hidden">
      <div className="p-4 xl:p-5">
        <SectionTitle title={`Work orders · ${rows.length}`} right={<SystemChip id="tmt" />} />
        <div className={filters}>
          <input type="search" aria-label="Find work orders" placeholder="Unit, job or order" className={`${field} min-w-32 flex-1 max-sm:basis-full`} value={query} onChange={e => setQuery(e.target.value)} />
          <select className={field} aria-label="Work order hub" value={hub} onChange={e => setHub(e.target.value)}>
            <option value="">All hubs</option>
            {config.hubs.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
          <select className={field} aria-label="Work order status" value={status} onChange={e => setStatus(e.target.value)}>
            <option value="all">All work</option>
            <option value="down">Out of service</option>
            <option value="carry">Into next week</option>
            <option value="waiting_parts">Awaiting parts</option>
            <option value="scheduled">Scheduled</option>
          </select>
        </div>
        {order ? (
          compact ? (
            <Sheet open={open} onOpenChange={setOpen} title={`Unit ${order.unit}`} description="Maintenance · Work order">{details}</Sheet>
          ) : details
        ) : (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-sm text-muted">No matching orders.<Button size="sm" onClick={clear}>Clear filters</Button></div>
        )}
      </div>
      {rows.length > 0 && (
        compact ? (
          <MobileRecords key={hub + status + query} items={rows.map(w => ({
            id: w.id, name: `Unit ${w.unit}`, value: usd(w.estCost), detail: w.type,
            note: `${hubById(w.hubId)?.name} · ${w.status === "waiting_parts" ? "Awaiting parts" : w.outOfService ? "In shop" : "Scheduled"}`,
          }))} select={id => { select(id); setOpen(true); }} />
        ) : <>
          <div className="grid grid-cols-[1.6fr_1fr_auto] gap-2 border-y border-line bg-panel-2 px-4 py-2 text-[11px] font-medium text-muted">
            <span>Unit / work</span><span>Hub / status</span><span>Est. cost</span>
          </div>
          <div className="max-h-60 sm:max-h-80 divide-y divide-line overflow-auto" aria-label="Matching work orders">
            {rows.map(w => (
              <Row detailId="work-order-detail" key={w.id} active={order.id === w.id} onClick={() => select(w.id)} className="grid-cols-[1.6fr_1fr_auto]">
                <span><strong>Unit {w.unit}</strong><span className="mt-0.5 block text-muted">{w.type}</span></span>
                <span>{hubById(w.hubId)?.name}<span className="mt-0.5 block text-muted">{w.status === "waiting_parts" ? "Awaiting parts" : w.status === "open" ? "In shop" : "Scheduled"}</span></span>
                <span className="font-medium">{usd(w.estCost)}</span>
              </Row>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}

function TireModel({ tires, limitation }: Pick<View, "tires" | "limitation">) {
  const [volume, setVolume] = useState(1500);
  const [share, setShare] = useState(85);
  const forecast = tires && tireScenario(tires.records, volume, share);

  return (
    <Card className="min-w-0 p-4 xl:p-5">
      <SectionTitle title="Tire sourcing" sub="Annual purchasing scenario" right={<SystemChip id="tmt" />} />
      {tires && forecast ? (
        <div className="space-y-4">
          <div className="rounded-lg bg-panel-2 px-4 py-3" aria-live="polite">
            <div className="text-xs font-medium text-ink-2">Savings vs. all domestic</div>
            <div className="my-1 text-3xl font-semibold tracking-tight text-ink">{usd(forecast.savings)}</div>
            <div className="text-xs text-ink-2">{forecast.vsRecentMix === 0 ? "Matches the recent sourcing mix." :
              `${usd(Math.abs(forecast.vsRecentMix))} ${forecast.vsRecentMix > 0 ? "below" : "above"} the recent sourcing mix at this volume`}</div>
          </div>
          <Range label="Tires per year" min={1000} max={2000} step={50} value={volume} display={num(volume)} onChange={setVolume} />
          <Range label="Sourcing program share" min={0} max={100} step={1} value={share} display={pct(share, 0)} onChange={setShare} />
          <div>
            <div className="mb-2 flex h-2.5 overflow-hidden rounded-full bg-line-strong" aria-hidden>
              <div className="h-full bg-accent motion-safe:transition-[width]" style={{ width: `${share}%` }} />
            </div>
            <dl className="space-y-2">
              <DetailRow label={`Program · ${usd(forecast.programPrice)} each`}>{num(forecast.sourced)} tires</DetailRow>
              <DetailRow label={`Domestic · ${usd(forecast.domesticPrice)} each`}>{num(volume - forecast.sourced)} tires</DetailRow>
              <DetailRow label="Annual budget">{usd(forecast.budget)}</DetailRow>
            </dl>
          </div>
          <div className="space-y-2 border-t border-line pt-3 text-xs text-muted">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{tires.installs} installs · {tires.programShare}% program</span>
              <Button size="sm" className="max-lg:h-11 max-lg:text-sm" onClick={() => setShare(tires.programShare)}>Use recent mix</Button>
            </div>
            <p>Purchase prices only. Freight, tire life and installation costs are excluded.</p>
          </div>
        </div>
      ) : <p className="text-sm text-muted">Both supplier groups need price records before a comparison is available.</p>}
      {limitation && <div className="mt-4 flex items-start gap-2 rounded-lg bg-warn-soft p-3 text-xs text-warn"><TriangleAlert size={15} className="shrink-0" /><p>{limitation} Tire cost per mile needs longer wear records.</p></div>}
    </Card>
  );
}

export function Maintenance({ director }: Props) {
  const { data } = useData("desk:maintenance", maintenanceDesk);
  const v = data?.view;
  const compact = useCompact("(max-width: 1023px)");
  const [tab, changeTab] = useState("orders");
  return (
    <Desk director={director} traceId={data?.traceId} sub="Check which trucks will miss Monday’s roster and model tire purchases.">
      {v && <>
        <Metrics items={[
          ["Open work orders", num(v.workOrders.length), "All hubs · TMT"],
          ["Out of service", num(v.outOfServiceUnits), "Units in the shop", v.outOfServiceUnits ? "warn" : undefined],
          ["Into next week", num(v.carryover.length), `Still in shop · ${dayLabel(calendarWeekStartDay(1))}`],
          ["Estimated cost", usd(v.estCost), "All open work"],
        ]} />
        {compact && <SegTabs label="Maintenance view" value={tab} onChange={changeTab} tabs={[
          { id: "orders", label: "Work orders" }, { id: "tires", label: "Tire sourcing" },
        ]} />}
        <div className={columns}>
          <div className="min-w-0" hidden={compact && tab !== "orders"}><WorkOrders view={v} /></div>
          <div className="min-w-0" hidden={compact && tab !== "tires"}><TireModel tires={v.tires} limitation={v.limitation} /></div>
        </div>
      </>}
    </Desk>
  );
}
