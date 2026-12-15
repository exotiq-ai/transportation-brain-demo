"use client";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  CircleDot,
  Clock3,
  FileSearch,
  Gauge,
  MapPin,
  MonitorPlay,
  Navigation,
  Search,
  Truck,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button, Sheet, Skeleton } from "@/components/ui";
import { SystemChip } from "@/components/shared/bits";
import { config } from "@/lib/config";
import { runPlan } from "@/lib/agents/run";
import { loadNetwork, type Network } from "@/lib/fleet";
import { usd, num, pct } from "@/lib/format";
import { nearby } from "@/lib/geo/routes";
import { position, signal, statusNames, type FleetUnit } from "@/lib/kpi/fleet";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useSession } from "@/lib/store/session";
import { DEMO_NOW, formatDateTime, formatTime } from "@/lib/time";
import { useData } from "@/lib/useData";
import { cn } from "@/lib/utils";
import { Wall } from "./Wall";
import { FleetMap } from "./FleetMap";

const tone: Record<string, string> = {
  loaded: "text-good",
  empty: "text-warn",
  late: "text-bad",
  at_hub: "text-muted",
  in_shop: "text-sim",
};
const filterNames: Record<string, string> = {
  all: "All units",
  moving: "In transit",
  late: "Behind schedule",
  border: "Cross-border",
  empty: "Empty",
  at_hub: "At hub",
  in_shop: "In shop",
};
function matches(u: FleetUnit, id: string) {
  if (id === "moving") return !!u.route;
  if (id === "border") return !!u.manifest;
  if (id === "late") return signal(u) === "late";
  return id === "all" || u.status === id;
}

export function FleetPage() {
  const role = useSession((s) => s.role);
  const epoch = useSession((s) => s.epoch);
  const { data } = useData("network", loadNetwork);
  return data ? (
    <Workspace key={role + epoch} data={data} />
  ) : (
    <div className="p-6">
      <Skeleton className="h-[75vh]" />
    </div>
  );
}

function Workspace({ data }: { data: Network }) {
  const params = useSearchParams();
  const router = useRouter();
  const openTrace = useSession((s) => s.openTrace);
  const [wall, setWall] = useState(false);
  const [query, setQuery] = useState("");
  const [minute, setMinute] = useState(0);
  const mode = params.get("status") || "all";
  const filter = Object.hasOwn(filterNames, mode) ? mode : "all";
  const hub = config.hubs.find((h) => h.id === params.get("hub"));
  const unit = params.get("unit");
  const selected = data.units.find((u) => u.unit === unit);
  const filtered = useMemo(
    () =>
      data.units
        .filter(
          (u) =>
            (!hub || u.hubId === hub.id) &&
            matches(u, filter) &&
            [u.unit, u.driver, u.currentLoadId, u.load?.lane, u.load?.customer, u.location]
              .join(" ")
              .toLowerCase()
              .includes(query.trim().toLowerCase().replace(/^#/, "")),
        )
        .sort((a, b) => rank(a) - rank(b) || a.unit.localeCompare(b.unit)),
    [data, filter, hub, query],
  );
  const shown = selected && !filtered.includes(selected) ? [selected, ...filtered] : filtered;
  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([key, val]) => (val ? next.set(key, val) : next.delete(key)));
    router.replace("/fleet" + (next.size ? "?" + next.toString() : ""), { scroll: false });
  };
  function rank(u: FleetUnit) {
    return u.unit === "4417" ? -2 : signal(u) === "late" ? -1 : 0;
  }
  const pickHub = (id: string) => {
    setQuery("");
    update({ unit: "", hub: id });
  };
  const pickUnit = (u: FleetUnit) => update({ unit: u.unit });
  const clear = () => {
    setQuery("");
    router.replace("/fleet", { scroll: false });
  };
  return (
    <div className="mx-auto flex max-w-[1800px] flex-col p-3 sm:p-5 lg:h-full lg:min-h-[680px] xl:px-7">
      {wall && <Wall network={data} close={() => setWall(false)} />}
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h1 className="text-[25px] font-semibold tracking-[-.04em]">Fleet map</h1>
          <span className="text-xs text-muted">
            {formatTime(DEMO_NOW)} ET snapshot · {num(data.units.length)} units
          </span>
        </div>
        <div className="flex items-center gap-4">
          <button
            aria-label="View sources"
            className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-accent"
            onClick={() => openTrace(data.traceId)}
          >
            <FileSearch className="size-4" />
            <span className="hidden sm:inline">View sources</span>
          </button>
          <Button
            size="sm"
            variant="primary"
            className="hidden whitespace-nowrap text-xs md:flex"
            onClick={() => setWall(true)}
          >
            <MonitorPlay size={15} />
            Wall mode
          </Button>
        </div>
      </div>
      <div className="mb-3 flex items-center gap-2 overflow-x-auto pb-1">
        {Object.entries(filterNames).map(([id, label]) => (
          <button
            key={id}
            onClick={() => {
              setQuery("");
              update({ status: id === "all" ? "" : id, unit: "" });
            }}
            aria-pressed={filter === id}
            data-testid={"fleet-filter-" + id}
            className={cn(
              "flex h-8 shrink-0 items-center gap-2 rounded-lg border px-2.5 text-xs font-medium transition",
              filter === id
                ? "border-accent bg-accent text-accent-ink"
                : "border-line bg-panel text-ink-2 hover:border-accent",
            )}
          >
            {label}
            <span className={cn(filter === id ? "opacity-90" : id === "late" ? "text-bad" : "text-muted")}>
              {data.units.filter((u) => (!hub || u.hubId === hub.id) && matches(u, id)).length}
            </span>
          </button>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_328px] xl:grid-cols-[minmax(0,1fr)_360px]">
        <div data-demo="fleet-tracking" className="h-[410px] overflow-hidden rounded-xl shadow-sm lg:h-full">
          <FleetMap
            suspended={wall}
            units={shown}
            selected={selected}
            hub={hub?.id}
            onUnit={pickUnit}
            onHub={pickHub}
            crossBorder={filter === "border"}
            onTime={selected ? setMinute : undefined}
          />
        </div>
        <div className="flex max-h-[730px] min-h-0 flex-col overflow-hidden rounded-xl border border-line bg-panel shadow-sm lg:max-h-full">
          {selected ? (
            <UnitDetail key={selected.unit} u={selected} minute={minute} onClose={() => update({ unit: "" })} />
          ) : (
            <>
              <div className="space-y-3 border-b border-line p-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold">
                    Units <span className="ml-1 text-muted">{filtered.length}</span>
                  </h2>
                  <select
                    aria-label="Home hub"
                    className="max-w-[150px] cursor-pointer bg-panel text-xs font-medium text-ink-2"
                    value={hub?.id ?? ""}
                    onChange={(e) => pickHub(e.target.value)}
                  >
                    <option value="">All hubs</option>
                    {config.hubs.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2 rounded-lg border border-line bg-panel-2 px-2.5 focus-within:border-accent">
                  <Search className="size-4 text-muted" />
                  <input
                    aria-label="Find unit, driver, load or customer"
                    data-testid="fleet-search"
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && filtered[0]) pickUnit(filtered[0]);
                    }}
                    className="h-9 min-w-0 flex-1 text-xs outline-none"
                    placeholder="Unit, driver, load or customer"
                  />
                </div>
                {hub && (
                  <button
                    className="flex items-center gap-1.5 text-xs font-medium text-accent"
                    onClick={() => pickHub("")}
                  >
                    <MapPin className="size-3.5" />
                    {hub.name} · clear hub
                    <X className="size-3.5" />
                  </button>
                )}
                {unit && !selected && <p className="text-xs text-warn">Unit {unit} is outside this fleet.</p>}
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto" data-testid="fleet-directory">
                {!filtered.length && (
                  <div className="p-5 text-sm text-muted">
                    No matching units.{" "}
                    <button className="text-accent" onClick={clear}>
                      Clear filters
                    </button>
                  </div>
                )}
                {filtered.map((u) => (
                  <button
                    key={u.unit}
                    data-testid={"unit-" + u.unit}
                    onClick={() => pickUnit(u)}
                    className="group flex w-full items-center gap-2.5 border-b border-line p-3.5 text-left transition hover:bg-panel-2"
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-panel-2 text-muted group-hover:bg-accent-soft group-hover:text-accent">
                      <Truck className="size-[17px]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 text-[13px] font-semibold">
                        #{u.unit}
                        <span className={cn("flex items-center gap-1 text-[11px] font-medium", tone[signal(u)])}>
                          <CircleDot className="size-3" />
                          {statusNames[signal(u)]}
                        </span>
                      </div>
                      <div className="mt-1 truncate text-[11px] text-muted">
                        {u.load?.id ?? u.driver} · {u.load?.lane ?? u.location}
                      </div>
                    </div>
                    <ChevronRight className="size-3.5 text-muted" />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-1 pt-2.5 text-[11px] text-muted">
        <span>
          Simulated travel along approximate roads. Counts, driver hours and speed reflect dispatch at{" "}
          {formatTime(DEMO_NOW)} ET.
        </span>
        <span>Map data · Natural Earth</span>
      </div>
    </div>
  );
}

function UnitDetail({ u, minute, onClose }: { u: FleetUnit; minute: number; onClose: () => void }) {
  const { load, manifest, order, fuel, toll } = u;
  const role = useSession((s) => s.role);
  const ceo = role === "ceo";
  const { progress, point } = position(u, minute);
  const location =
    !u.route || minute === 0
      ? u.location
      : progress === 1
        ? (load?.destination ?? u.hub)
        : progress === 0
          ? u.start
          : nearby(point);
  const moment = formatTime(DEMO_NOW.getTime() + minute * 60_000);
  const [review, setReview] = useState(false);
  const [note, setNote] = useState("Confirm the receiving window and flag any change for customer service.");
  const approval = useApprovalsStore((s) =>
    s.approvals.find(
      (a) =>
        a.toolId === "mcleod.requestCheckIn" &&
        (a.args as { unit: string }).unit === u.unit &&
        ["approved", "pending"].includes(a.status),
    ),
  );
  const request = async () => {
    if (!load || !note.trim() || approval) return;
    setReview(false);
    await runPlan({
      role,
      actor: "dispatch_monitor",
      trigger: "Verify arrival for " + load.id,
      instant: true,
      plan: async ({ call }) => {
        await call("samsara.getVehicleLocations", { units: [u.unit] });
        await call("mcleod.getLoads", { loadId: load.id });
        const r = await call(
          "mcleod.requestCheckIn",
          { unit: u.unit, loadId: load.id, eta: formatDateTime(load.deliverAt), note: note.trim() },
          {
            approval: {
              directorSlug: "operations",
              risk: "low",
              rationale:
                load.customer +
                " · " +
                load.lane +
                ". Last dispatch status: " +
                statusNames[signal(u)] +
                ". " +
                u.driver +
                " has " +
                u.hoursRemaining +
                " hours remaining.",
            },
          },
        );
        return {
          answer: "Check-in " + r.approvalId + " queued. Nothing sent.",
          reasoning:
            "Matched the dispatch record to the last tractor ping. A human dispatcher needs to confirm the appointment before making any change.",
        };
      },
    });
    toast("Check-in queued for review. Nothing sent.");
  };
  return (
    <div className="reveal min-h-0 overflow-y-auto p-4" data-testid="unit-detail">
      <button
        className="mb-4 flex items-center gap-2 text-xs font-medium text-muted hover:text-accent"
        onClick={onClose}
      >
        <ArrowLeft className="size-4" />
        Back to units
      </button>
      <div className="flex items-center justify-between">
        <h2 className="text-[22px] font-semibold">Unit #{u.unit}</h2>
        <span className={cn("text-xs font-semibold", tone[signal(u)])}>{statusNames[signal(u)]}</span>
      </div>
      <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
        {u.driver} · {u.hub} base · Ping {formatTime(u.lastPingAt)}
      </div>
      <div className="mt-4 rounded-xl border border-line bg-panel-2 p-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <Navigation className="size-3.5 fill-accent text-accent" />
          <span data-testid="map-position" className="min-w-0">
            {location}
          </span>
          {u.route && <span className="ml-auto shrink-0 text-[11px] font-medium text-muted">{moment}</span>}
        </div>
        <div className="mt-3 flex gap-4 text-xs text-muted">
          <span className="flex items-center gap-1">
            <Gauge className="size-3.5" />
            {u.speedMph} mph
          </span>
          <span className="flex items-center gap-1">
            <Clock3 className="size-3.5" />
            {u.hoursRemaining.toFixed(1)} h left
          </span>
        </div>
        {u.route && (
          <>
            <div className="mt-4 flex items-center justify-between gap-2 text-xs font-medium">
              <span>{u.start}</span>
              <ArrowRight className="size-3.5 text-muted" />
              {load?.destination ?? u.hub}
            </div>
            <div className="relative my-2 h-1 rounded bg-line-strong">
              <div className="h-full rounded bg-accent transition-all" style={{ width: pct(progress * 100) }} />
            </div>
            <div className="flex items-center justify-between text-[11px] text-muted">
              <span>
                {minute === 0 ? "Snapshot" : minute > 0 ? "Projection" : "Replay"} · {pct(progress * 100, 0)}
              </span>
              {load && (
                <span>
                  {num(load.loadedMiles * (1 - progress))} of {num(load.loadedMiles)} mi left
                </span>
              )}
            </div>
          </>
        )}
      </div>
      {load && (
        <section className="mt-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">{load.id}</h3>
            <SystemChip id="mcleod" />
          </div>
          <p className="mt-1 text-[13px]">{load.customer}</p>
          <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
            <span>
              <span className="mb-1 block text-[11px] text-muted">Pickup · ET</span>
              {formatDateTime(load.pickupAt)}
            </span>
            <span>
              <span className="mb-1 block text-[11px] text-muted">ETA · ET</span>
              {formatDateTime(load.deliverAt)}
            </span>
          </div>
          {approval ? (
            <Link
              className="mt-4 flex items-center gap-2 text-xs font-semibold text-accent"
              href={"/approvals#" + approval.id}
            >
              <Check className="size-4" />
              {approval.id} · {approval.status}
              <ArrowUpRight className="size-4" />
            </Link>
          ) : (
            <Button
              className="mt-4 w-full text-xs"
              variant="primary"
              data-testid="draft-check"
              onClick={() => setReview(true)}
            >
              Draft dispatch check-in
              <ArrowRight className="size-3.5" />
            </Button>
          )}
          <Sheet
            open={review}
            onOpenChange={setReview}
            title="Verify delivery window"
            description="Approval required · Simulated McLeod request"
            width="max-w-md"
          >
            <div className="space-y-4 p-5">
              <p className="font-semibold">
                {load.id} · {load.customer}
              </p>
              <p>
                {load.lane} · ETA {formatDateTime(load.deliverAt)} ET
              </p>
              <label className="block text-sm">
                Dispatch note
                <textarea
                  className="mt-2 block h-28 w-full rounded-lg border border-line p-3 text-sm"
                  maxLength={400}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
              <p className="text-xs text-muted">
                This adds a request to Operations approvals. No one will be contacted.
              </p>
              <Button variant="primary" disabled={!note.trim()} onClick={request}>
                Queue for approval
              </Button>
            </div>
          </Sheet>
        </section>
      )}
      <div className="mt-4 space-y-3 border-t border-line pt-4 text-xs">
        {manifest && (
          <RecordLine
            id="borderconnect"
            href={ceo ? "/directors/crossborder?load=" + load?.id : undefined}
            text={manifest.status.replaceAll("_", " ")}
          />
        )}
        {order && (
          <RecordLine
            id="tmt"
            href={ceo ? "/directors/maintenance?unit=" + u.unit : undefined}
            text={order.type + " · " + order.status.replaceAll("_", " ")}
          />
        )}
        {order?.expectedBackAt && (
          <div className="text-muted">Expected back {formatDateTime(order.expectedBackAt)}</div>
        )}
        <RecordLine
          id="samsara"
          href={ceo ? "/directors/safety?unit=" + u.unit : undefined}
          text={ceo ? "Driver record" : "Location & hours"}
        />
        {(fuel || toll) && <h3 className="pt-1 text-xs font-semibold">Previous seven days</h3>}
        {fuel && (
          <RecordLine
            id="wex"
            text={usd(fuel.spend) + " · " + num(fuel.gallons) + " gal"}
            href={"/directors/finance?unit=" + u.unit}
          />
        )}
        {fuel?.planPct != null && <RecordLine id="xpertfuel" text={fuel.planPct + "% on plan"} />}
        {toll && <RecordLine id="prepass" text={usd(toll.tolls) + " · " + toll.bypasses + " bypasses"} />}
      </div>
    </div>
  );
}

function RecordLine({ id, href, text }: { id: string; href?: string; text: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <SystemChip id={id} />
      {href ? (
        <Link href={href} className="flex items-center gap-1 text-right font-medium text-accent hover:underline">
          {text}
          <ArrowUpRight className="size-3.5 shrink-0" />
        </Link>
      ) : (
        <span>{text}</span>
      )}
    </div>
  );
}
