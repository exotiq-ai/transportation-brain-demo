"use client";

import { Check, Download, ListPlus, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { SystemChip } from "@/components/shared/bits";
import { useCompact } from "@/components/shared/useCompact";
import { Button, Card, SectionTitle, SegTabs, Sheet } from "@/components/ui";
import { safetyDesk } from "@/lib/departmentSelectors";
import { num, pct } from "@/lib/format";
import { coachingView, type DriverScore } from "@/lib/kpi/department";
import { useData } from "@/lib/useData";
import { cn } from "@/lib/utils";
import { columns, Desk, DetailRow, field, MapLink, Metrics, MobileRecords, Range, Row, type Props } from "./Common";

type View = Awaited<ReturnType<typeof safetyDesk>>["view"];

function Shortlist({ drivers, toggle }: { drivers: DriverScore[]; toggle: (id: string) => void }) {
  const body = [
    "Coaching review • SIMULATED DATA • No messages sent",
    "Review event context with the driver before assigning any follow-up.",
    ...drivers.map(d => `${d.driver} (${d.driverId}) · ${d.hub} · Score ${d.score} · ${d.harshEvents} harsh events · ${d.idlePct}% idle`),
  ].join("\n");
  return (
    <div className="space-y-2 lg:border-t lg:border-line lg:pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Review list · {drivers.length}</h3>
        {drivers.length > 0 && <a href={`data:text/plain;charset=utf-8,${encodeURIComponent(body)}`} download="simulated-coaching-list.txt" className="inline-flex items-center gap-1 text-sm font-semibold lg:text-xs text-accent hover:underline"><Download size={13} />Download</a>}
      </div>
      {drivers.length > 0 && <ul className="divide-y divide-line lg:max-h-32 lg:overflow-y-auto">
        {drivers.map(d => (
          <li key={d.driverId} className="flex items-center justify-between gap-2 py-1 text-sm lg:text-xs">
            <span>{d.driver} · {d.driverId} · {d.hub}</span>
            <Button variant="ghost" size="sm" className="max-lg:size-11" aria-label={`Remove ${d.driverId}`} onClick={() => toggle(d.driverId)}><X size={13} /></Button>
          </li>
        ))}
      </ul>}
      <p className="text-xs text-muted">This list stays on this page. Download a copy before leaving. No one is contacted.</p>
    </div>
  );
}

function Coaching({ view }: { view: View }) {
  const unit = useSearchParams().get("unit");
  const [threshold, setThreshold] = useState(unit ? 100 : 75);
  const [hub, selectHub] = useState("");
  const [query, setQuery] = useState(unit ?? "");
  const compact = useCompact("(max-width: 1023px)");
  const [tab, setTab] = useState("drivers");
  const [open, setOpen] = useState(!!unit);
  const [selected, select] = useState("");
  const [shortlist, setShortlist] = useState<string[]>([]);
  const toggle = (id: string) => setShortlist(ids => ids.includes(id) ? ids.filter(v => v !== id) : [...ids, id]);
  const { candidates, hubs, average } = coachingView(view.drivers, threshold);
  const filtered = candidates.filter(d => (!hub || d.hub === hub) &&
    [d.driver, d.driverId, d.unit].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const driver = filtered.find(d => d.driverId === selected) ?? filtered[0];
  const vehicle = view.units.find(u => u.unit === driver?.unit);
  const { carrier } = view;
  const thresholdControl = <Range label="Review scores below" min={70} max={100} step={1} value={threshold} display={num(threshold)} onChange={setThreshold} />;
  const details = driver && (
            <section id="coaching-detail" className="space-y-3 p-4 lg:rounded-lg lg:border lg:border-line lg:bg-panel-2 lg:p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div><h3 className="text-base font-semibold">{driver.driver}</h3><p className="text-xs text-muted">{driver.driverId} · {driver.hub}</p></div>
                <span className="text-2xl font-semibold tracking-tight">{driver.score}<span className="text-xs font-normal text-muted"> / 100</span></span>
              </div>
              <p className="text-[15px] lg:text-[13px] leading-relaxed text-ink-2">
                {driver.harshEvents ? `Review the context of ${driver.harshEvents} harsh event${driver.harshEvents === 1 ? "" : "s"}. ` : "No harsh events recorded. "}
                Ask about loading waits and other causes of idle time ({driver.idlePct}%) before setting a coaching goal.
              </p>
              {driver.unit && <div className="space-y-1">
                {vehicle && <div className="text-xs text-muted">PrePass · {vehicle.bypasses} unit bypasses in 7 days</div>}
                <MapLink unit={driver.unit} />
              </div>}
              <Button variant={shortlist.includes(driver.driverId) ? "outline" : "primary"} className="w-full max-lg:h-12 max-lg:text-[15px]" onClick={() => { toggle(driver.driverId); setOpen(false); }}>
                {shortlist.includes(driver.driverId) ? <><Check size={15} />Remove from review list</> : <><ListPlus size={15} />Add to review list</>}
              </Button>
            </section>
  );
  const reviewList = <Shortlist drivers={view.drivers.filter(d => shortlist.includes(d.driverId))} toggle={toggle} />;
  const inspection = (
    <section className="lg:border-t lg:border-line lg:pt-4">
      <SectionTitle title="Carrier inspections" sub="Out-of-service rates · 24 months" right={<SystemChip id="fmcsa" />} />
      <dl className="space-y-2">
        <DetailRow label="Vehicle">{pct(carrier.vehicleOutOfServicePct)}</DetailRow>
        <DetailRow label="Driver">{pct(carrier.driverOutOfServicePct)}</DetailRow>
      </dl>
    </section>
  );

  return (
    <>
      <Metrics items={[
        ["Fleet score", num(average, 1), compact ? `${num(view.drivers.length)} drivers` : `${num(view.drivers.length)} drivers · Samsara`],
        ["Below review line", num(candidates.length), compact ? `Under ${threshold} · all hubs` : `Score under ${threshold} · all hubs`],
        [compact ? "Inspections" : "Roadside inspections", num(carrier.inspections24mo), "FMCSA · 24 months"],
        ["Reported crashes", num(carrier.crashes24mo), "FMCSA · 24 months"],
      ]} />
      {compact && <SegTabs label="Safety view" value={tab} onChange={setTab} tabs={[
        { id: "drivers", label: "Drivers" }, { id: "hubs", label: "Hubs" }, { id: "list", label: `Review list (${shortlist.length})` },
      ]} />}
      {compact && tab === "list" ? <Card className="p-4">{reviewList}</Card> :
      <div className={columns}>
        <Card className="min-w-0 overflow-hidden">
          <div className="p-4 xl:p-5">
            {compact && tab === "drivers" && thresholdControl}
            {(!compact || tab === "hubs") && <>
            <SectionTitle title={compact ? "Scores by hub" : "Coaching review"} sub={compact ? `Select a hub to review scores below ${threshold}.` : "Select a hub to narrow the list."} right={<SystemChip id="samsara" />} />
            <div className="grid gap-2 lg:grid-cols-3">
              {hubs.map(h => (
                <button key={h.hub} type="button" aria-pressed={h.hub === hub} onClick={() => { selectHub(compact ? h.hub : hub === h.hub ? "" : h.hub); setQuery(""); setTab("drivers"); }}
                  className={cn("rounded-lg border p-2.5 text-left transition-colors", h.hub === hub ? "border-accent bg-accent-soft" : "border-line hover:border-accent")}>
                  <span className="flex flex-wrap justify-between gap-x-1 text-[15px] font-semibold lg:text-xs">{h.hub}<span>{h.count} / {h.total}</span></span>
                  <span className="my-2 block h-1.5 rounded-full bg-line"><span className="block h-full rounded-full bg-muted motion-safe:transition-[width]" style={{ width: `${h.pct}%` }} /></span>
                  <span className="text-xs lg:text-[11px] text-muted">{pct(h.pct)} below line</span>
                </button>
              ))}
            </div>
            </>}
            {(!compact || tab === "drivers") && <div className="flex flex-wrap items-center gap-2 lg:mt-4">
              <span className="mr-auto font-semibold max-lg:order-2 lg:text-xs">{hub || "All hubs"} · {filtered.length} drivers</span>
              <input type="search" aria-label="Find a driver" value={query} placeholder="Name, ID or unit" onChange={e => setQuery(e.target.value)} className={`${field} w-full lg:w-36`} />
              {(hub || query) && <Button size="sm" className="max-lg:order-3 max-lg:h-11" onClick={() => { setQuery(""); selectHub(""); }}>Clear</Button>}
            </div>}
          </div>
          {compact ? tab === "drivers" && (
            filtered.length ? <MobileRecords key={hub + query + threshold}
              items={filtered.map(d => ({
                id: d.driverId, name: d.driver,
                value: <span className="inline-flex items-center gap-1.5">{shortlist.includes(d.driverId) && <Check size={16} className="text-good" aria-label="On review list" />}{d.score} / 100</span>,
                detail: `${d.hub} · ${d.driverId}`,
                note: `${d.harshEvents} harsh event${d.harshEvents === 1 ? "" : "s"} · ${d.idlePct}% idle`,
              }))}
              select={id => { select(id); setOpen(true); }}
            /> : <p className="px-4 pb-4 text-sm text-muted">No matches. Raise the score threshold or clear your search.</p>
          ) : <>
          <div className="grid grid-cols-[1.6fr_1fr_1fr_0.8fr] gap-2 border-y border-line bg-panel-2 px-4 py-2 text-[11px] font-medium text-muted">
            <span>Driver / hub</span><span>Score</span><span>Harsh events</span><span className="text-right">Idle</span>
          </div>
          <div className="max-h-60 sm:max-h-80 divide-y divide-line overflow-auto">
            {!filtered.length && <p className="p-4 text-sm text-muted">No matches below {threshold}. Adjust the line or clear the filters.</p>}
            {filtered.map(d => (
              <Row detailId="coaching-detail" key={d.driverId} active={driver === d} onClick={() => select(d.driverId)} className="grid-cols-[1.6fr_1fr_1fr_0.8fr]">
                <span>
                  <span className="inline-flex items-center gap-1 font-semibold">{d.driver}{shortlist.includes(d.driverId) && <Check size={13} className="text-good" aria-label="On review list" />}</span>
                  <span className="mt-0.5 block text-[11px] text-muted">{d.driverId} · {d.hub}</span>
                </span>
                <strong>{d.score}</strong><span>{d.harshEvents}</span><span className="text-right">{d.idlePct}%</span>
              </Row>
            ))}
          </div>
          </>}
        </Card>
        {compact ? <>
          {driver && <Sheet open={open} onOpenChange={setOpen} title="Coaching review">{details}</Sheet>}
          {tab === "hubs" && <Card className="p-4">{inspection}</Card>}
        </> : <Card className="min-w-0 space-y-4 p-4 xl:p-5">
          {thresholdControl}
          {details}
          {reviewList}
          {inspection}
        </Card>}
      </div>}
    </>
  );
}

export function Safety({ director }: Props) {
  const { data } = useData("desk:safety", safetyDesk);
  return (
    <Desk director={director} traceId={data?.traceId} sub="Set a review line by score and build a coaching list for the next shift.">
      {data && <Coaching view={data.view} />}
    </Desk>
  );
}
