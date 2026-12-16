"use client";
import Link from "next/link";
import { ArrowRight, ChevronRight, FileSearch, ShieldCheck, LockKeyhole, GitCompareArrows, Route } from "lucide-react";
import { Button, Sheet } from "@/components/ui";
import { config, directorBySlug, systemById } from "@/lib/config";
import { canSeeDirector } from "@/lib/permissions";
import { useSession } from "@/lib/store/session";
import { useData } from "@/lib/useData";
import { loadDashboard } from "@/lib/selectors";
import { loadShop } from "@/lib/dispatch";
import { pct } from "@/lib/format";
import type { CapacityPoint } from "@/lib/kpi/derive";
import { capacityScenario } from "@/lib/kpi/dispatch";
import { TryRead } from "./SourceExplorer";
import { SystemMark } from "./SystemMark";
import { bySource, groupFor, stageLabel, controls, decemberClients, type Stage } from "./december";
import type { Point } from "./architecture";

const stageList: Stage[] = ["production", "indirect", "off", "next", "request", "omitted"];
type Select = (key: string) => void;
const changes = [
  [
    "mcleod",
    "Operations and Finance split",
    "McLeod operations is listed in production. Finance and the new Meraki entry are Admin only.",
  ],
  [
    "tmt",
    "Maintenance has two paths",
    "The TMT API is listed in production. TMT SQL is a separate read-only next step.",
  ],
  [
    "wex",
    "Fuel access is more specific",
    "WEX EFS lists three validated SOAP queries. ExpertFuel SQL still needs views. PC Miler remains under McLeod.",
  ],
  [
    "contpaqi",
    "Payroll has its own role",
    "The diagram now specifies a daily, limited read-only copy. CEO and Operations do not inherit that role.",
  ],
  [
    "dat",
    "Two sources are outside production",
    "DAT and PrePass are grouped as off, mocked or missing an API. Rate comparisons and tolls stay illustrative.",
  ],
  [
    "borderconnect",
    "Three source entries are absent",
    "BorderConnect, Hotel Engine and SoundCloud appear only in the November drawing. Confirm their status with IT.",
  ],
  [
    "mcp",
    "Access controls are explicit",
    "Entra ID, user OAuth, role checks, masking and audit are on the server. The external path runs through Cloudflare.",
  ],
  [
    "Claude",
    "Three clients show OAuth",
    "Claude, ChatGPT and Perplexity are marked connected. Grok is unconfirmed. Native tools are described as unchanged, although RingCentral and PowerPoint are no longer pictured.",
  ],
  [
    "internal",
    "An internal route is planned",
    "The proposed service API is the place to test access for a role-specific operating dashboard.",
  ],
];
export function ConnectionDirectory({ select }: { select: Select }) {
  return (
    <div className="grid items-start gap-4 pb-4 lg:grid-cols-3" data-testid="system-map" data-demo="system-map">
      {[[0], [1, 2, 3], [4, 5]].map((cols, i) => (
        <div key={i} className="grid gap-4">
          {cols.map((j) => {
            const stage = stageList[j];
            const list = groupFor(stage);
            return (
              <section key={stage} className="rounded-xl border border-line bg-panel">
                <h2 className="flex items-center justify-between border-b border-line px-4 py-3 text-sm font-semibold">
                  {stageLabel[stage]}
                  <span className="text-xs text-muted">{list.length}</span>
                </h2>
                {list.map((s) => (
                  <button
                    type="button"
                    key={s.id}
                    data-testid={"system-" + s.id}
                    className="flex min-h-14 w-full items-center gap-3 border-b border-line px-4 py-2 text-left last:border-0 hover:bg-panel-2"
                    onClick={() => select(s.id)}
                  >
                    <SystemMark id={s.mark ?? s.id} size={25} current />
                    <span className="text-sm font-medium">
                      {s.name}
                      <span className="block text-xs font-normal text-muted">{s.note}</span>
                    </span>
                    <ChevronRight className="ml-auto size-4 text-muted" />
                  </button>
                ))}
              </section>
            );
          })}
        </div>
      ))}
    </div>
  );
}
function ShopCheck({ gap, points }: { gap: CapacityPoint; points: CapacityPoint[] }) {
  const { data } = useData(`shop:${gap.hubId}`, (role) => loadShop(role, gap.hubId));
  if (!data)
    return (
      <p role="status" className="pt-2 text-muted">
        Matching TMT holds to Samsara…
      </p>
    );
  const plan = capacityScenario(points, gap, data.workOrders);
  return (
    <div className="mt-3 border-t border-line pt-3" data-testid="pilot-result">
      <p className="font-semibold">
        {data.workOrders.length} of {data.reported} shop units match Samsara
      </p>
      <p className="mt-1 text-ink-2">
        {plan.balanced
          ? `Borrow ${plan.incoming} slots from other hubs. If the shop releases ${plan.selection.units.length} trucks by Monday, coverage reaches ${pct(plan.projected)}.`
          : "Check unmatched units and release dates with Maintenance before adding capacity."}
      </p>
    </div>
  );
}
function Pilot({ select, close }: { select: Select; close: () => void }) {
  const { data } = useData("dashboard", loadDashboard);
  const gap = data?.workforce.points
    .filter((p) => p.weekOffset === 1 && p.gapLoads > 0)
    .sort((a, b) => b.gapLoads - a.gapLoads)[0];
  const vp = useSession((s) => s.role === "vp_operations");
  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-line bg-panel-2 p-4">
        <p className="mb-2 text-xs font-medium text-muted">
          Sample week · {gap?.hub ?? "Capacity"} · Target {config.kpis.workforce105.target}%
        </p>
        {!data && <p role="status">Reading sample bookings…</p>}
        {data && !gap && <p>All hubs meet the reserve target for next week.</p>}
        {gap && (
          <>
            <strong className="text-xl font-semibold tracking-tight">
              {gap.capacityLoads} slots for {gap.demandLoads} loads
            </strong>
            <p className="mt-1">
              {gap.capacityLoads >= gap.demandLoads
                ? "Bookings are covered."
                : gap.demandLoads - gap.capacityLoads + " loads are uncovered."}{" "}
              The reserve needs {gap.gapLoads} more slots.
            </p>
            {data && <ShopCheck gap={gap} points={data.workforce.points} />}
          </>
        )}
      </div>
      <div>
        <h3 className="mb-2 font-semibold">What to verify with IT</h3>
        {[
          ["mcleod", "Bookings and planned driver capacity"],
          ["samsara", "Unit ID, home hub, shop status and active load"],
          ["tmt", "Shop holds, work order IDs and estimated releases"],
        ].map(([id, text]) => (
          <button
            key={id}
            className="flex min-h-14 w-full items-center gap-3 border-b border-line py-2 text-left"
            onClick={() => select(id)}
          >
            <SystemMark current id={id} size={25} />
            <span>
              <b className="block font-medium">{bySource[id]?.name}</b>
              <span className="text-xs text-muted">{text}</span>
            </span>
            <ChevronRight className="ml-auto size-4 text-muted" />
          </button>
        ))}
      </div>
      <div>
        <strong className="font-semibold">Who acts</strong>
        <p className="mt-1 text-ink-2">
          The VP models transfers. Maintenance must confirm early releases. Escalate to the CEO if contracted loads are
          at risk.
        </p>
      </div>
      <p className="text-[13px] text-muted">
        The proposed internal service API still needs validation. Reconcile one closed week with dispatch before relying
        on the result.
      </p>
      <Link
        href="/directors/operations?tab=workforce#kpis"
        onClick={close}
        className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-ink"
        data-testid="pilot-open"
      >
        {vp ? "Model transfers" : "Open capacity plan"}
        <ArrowRight size={16} />
      </Link>
    </div>
  );
}

export function ConnectionDetails({
  selected,
  point,
  select,
  follow,
  preview,
}: {
  selected: string;
  point?: Point;
  select: Select;
  follow: Select;
  preview: () => void;
}) {
  const id = selected.replace(/^tools-/, "");
  const source = bySource[id];
  const client = decemberClients.find((c) => c.name === id);
  const director = point?.kind === "director" ? directorBySlug(id.slice(2)) : undefined;
  const role = useSession((s) => s.role);
  const close = () => select("");
  const system = systemById(id);
  const access = id === "contpaqi" ? "Payroll" : source?.permission;
  const descriptions: Record<string, string> = {
    mcp: "The company hosts the MCP server on IIS and .NET 10. The December drawing reports these controls. Discovery should test them with each intended role.",
    cloudflare:
      "The diagram puts an encrypted tunnel and web application firewall between desktop AI clients and the company MCP server. The proposed internal service follows a separate path.",
    internal:
      "A planned service API would let internal apps use the MCP server on the company network. Confirm identity, role scope and audit behavior with IT before building a dashboard on it.",
    data: "Define one calculation per operating metric. Compare one week against the dispatch report and record who owns the definition.",
    ceo: "A proposed decision queue links each exception to its evidence, owner and deadline. An approval here only records a simulated choice.",
    "p-owner":
      "The owner sees material changes and the decisions that require sign-off. Payroll and administrator access stay separate.",
    "p-leaders":
      "Operations owns empty miles, dispatch changes and next week’s coverage. The VP can propose transfers once the shop has confirmed availability.",
  };
  const compare = id === "compare",
    pilot = id === "pilot";
  const title = compare
    ? "What changed"
    : pilot
      ? "Can we cover next week?"
      : (source?.name ?? client?.name ?? point?.title ?? "Connection");
  const subtitle = compare
    ? "November 20 → December 10, 2026"
    : pilot
      ? "Proposed pilot · Simulated data"
      : source
        ? stageLabel[source.stage] + " · " + source.note
        : client
          ? client.connected
            ? "OAuth connected · December map"
            : "Trial · Connection unconfirmed"
          : ["cloudflare", "mcp"].includes(id)
            ? "Reported architecture · December 10"
            : "Proposed operating system";
  return (
    <Sheet
      open={!!selected}
      onOpenChange={(v) => {
        if (!v) close();
      }}
      title={title}
      description={subtitle}
      testId="system-panel"
      width="max-w-lg"
    >
      <div className="space-y-4 p-5 text-sm leading-relaxed">
        {pilot && <Pilot select={select} close={close} />}
        {compare && (
          <>
            <p className="rounded-xl bg-panel-2 p-4 text-ink-2">
              The December drawing lists {groupFor("production").length} production entries, including restricted ones.
              It shows three connected AI clients and an internal service API as a next step. This prototype uses
              simulated data throughout.
            </p>
            <Button onClick={preview} className="w-full" variant="primary">
              <Route size={16} />
              Trace a capacity decision
            </Button>
            <div className="divide-y divide-line">
              {changes.map(([key, heading, description]) => (
                <button
                  key={key}
                  type="button"
                  className="flex w-full items-start gap-3 py-4 text-left"
                  onClick={() => select(key)}
                >
                  <span className="mt-0.5">
                    {key === "internal" ? (
                      <Route className="size-6 text-accent" />
                    ) : (
                      <SystemMark id={key} current size={24} />
                    )}
                  </span>
                  <span>
                    <strong className="block font-semibold">{heading}</strong>
                    <span className="text-[13px] text-ink-2">{description}</span>
                  </span>
                  <ChevronRight className="ml-auto mt-1 size-4 shrink-0 text-muted" />
                </button>
              ))}
            </div>
          </>
        )}
        {source && (
          <>
            <div className="flex items-start gap-3">
              <SystemMark current id={source.mark ?? id} size={32} />
              <p>{source.use}</p>
            </div>
            {access && (
              <div className="flex items-start gap-3 rounded-lg bg-panel-2 p-3.5">
                <LockKeyhole size={16} className="mt-0.5 shrink-0" />
                <span>
                  <b>{access} only</b>
                  <span className="block text-[13px] text-ink-2">
                    The {role === "ceo" ? "CEO" : "VP Operations"} demo role cannot read this source.
                  </span>
                </span>
              </div>
            )}
            <div>
              <h3 className="mb-1 font-semibold">What to confirm</h3>
              <p className="text-ink-2">{source.check}</p>
            </div>
            {source.stage !== "omitted" && (
              <Button className="w-full" onClick={() => follow(id)}>
                <Route size={16} />
                {source.stage === "request" ? "View requests" : "Locate on map"}
              </Button>
            )}
            {system && ["production", "indirect"].includes(source.stage) && (!access || id === "contpaqi") && (
              <div className="-mx-5 border-t border-line">
                <TryRead
                  key={id}
                  system={system}
                  close={close}
                  via={
                    id === "pcmiler"
                      ? ["PC Miler", "McLeod", "MCP Server"]
                      : id === "contpaqi"
                        ? ["Daily copy", "Payroll role"]
                        : [source.name, "MCP Server"]
                  }
                />
              </div>
            )}
            {["off", "next", "omitted"].includes(source.stage) && (
              <p className="flex gap-2 border-t border-line pt-4 text-[13px] text-muted">
                <FileSearch size={16} className="mt-0.5 shrink-0" />
                No production read is assumed. Any examples using this source are illustrative.
              </p>
            )}
          </>
        )}
        {descriptions[id] && <p>{descriptions[id]}</p>}
        {id === "mcp" && (
          <>
            <div className="divide-y divide-line rounded-xl border border-line px-4">
              {controls.map((c) => (
                <div key={c} className="flex min-h-11 items-center gap-2">
                  <ShieldCheck className="size-4 text-accent" />
                  {c}
                </div>
              ))}
            </div>
            {["cloudflare", "internal"].map((key) => (
              <button
                type="button"
                key={key}
                className="flex min-h-10 w-full items-center justify-between text-left font-medium text-accent"
                onClick={() => select(key)}
              >
                {key === "cloudflare" ? "External clients through Cloudflare" : "Internal applications · Next"}
                <ChevronRight size={16} />
              </button>
            ))}
          </>
        )}
        {client && (
          <>
            <div className="flex items-center gap-2.5">
              <SystemMark id={client.name} size={30} />
              <strong>{client.connected ? "OAuth shown as connected" : "Trial pending confirmation"}</strong>
            </div>
            <p>
              These native tools are separate from the MCP server. They do not grant the client access to every company
              record.
            </p>
            <div className="grid grid-cols-2 gap-3">
              {[...client.tools, "Microsoft 365", ...client.office].map((t) => (
                <span key={t} className="flex items-center gap-2">
                  <SystemMark current id={t} size={23} />
                  {t}
                </span>
              ))}
            </div>
            <Button className="w-full" onClick={() => follow(id)}>
              <Route size={15} />
              Trace client
            </Button>
          </>
        )}
        {director &&
          (canSeeDirector(role, director.slug) ? (
            <Link
              className="inline-flex items-center gap-2 font-semibold text-accent"
              href={"/directors/" + director.slug}
              onClick={close}
            >
              Open {director.name}
              <ArrowRight size={15} />
            </Link>
          ) : (
            <p>This workspace is outside your demo role.</p>
          ))}
        {["internal", "mcp", "data", "ceo", "p-leaders", "p-owner", "mcleod", "tmt", "samsara"].includes(id) && (
          <Button className="w-full" onClick={preview} variant="primary">
            <Route size={15} />
            Trace a capacity decision
          </Button>
        )}
        {!pilot && !compare && (
          <button
            type="button"
            className="flex min-h-11 items-center gap-2 font-medium text-accent"
            onClick={() => select("compare")}
          >
            <GitCompareArrows size={16} />
            Compare with November
          </button>
        )}
      </div>
    </Sheet>
  );
}
