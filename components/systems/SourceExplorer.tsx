"use client";
import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  CircleCheck,
  FileSearch,
  LockKeyhole,
  Play,
  Unplug,
} from "lucide-react";
import { categoryIcon, ConnBadge, SimTag } from "@/components/shared/bits";
import { Button, Card } from "@/components/ui";
import { inspectSource } from "@/lib/agents/plans/inspect";
import { config, type SystemConfig, type BadgeKind } from "@/lib/config";
import { useSession } from "@/lib/store/session";
import { listTools } from "@/lib/tools/registry";
import { cn } from "@/lib/utils";

const actions: Record<string, [string, string]> = {
  samsara: ["Track unit 4417", "/fleet?unit=4417"],
  mcleod: ["Plan dispatch coverage", "/directors/operations?tab=workforce#kpis"],
  tmt: ["Review work orders", "/directors/maintenance"],
  pcmiler: ["Review Detroit returns", "/directors/operations?tab=deadhead#kpis"],
  xpertfuel: ["Check fuel and tolls", "/directors/finance?tab=spending"],
  eia: ["Model diesel impact", "/directors/operations?tab=cost#kpis"],
  fmcsa: ["Review safety scores", "/directors/safety"],
  dat: ["Model contract rates", "/directors/pricing"],
  wex: ["Inspect flagged fills", "/directors/finance"],
  prepass: ["Compare tolls by unit", "/fleet?unit=4417"],
  contpaqi: ["Open Finance", "/directors/finance"],
  borderconnect: ["Review draft L-20417", "/directors/crossborder?load=L-20417"],
  onprem_sql: ["Inspect cost per mile", "/directors/operations?tab=cost#kpis"],
};
const reads = listTools().filter((t) => t.access === "read");
const writes = listTools().filter((t) => t.access === "write");
const groups = [
  ["Dispatch & equipment", "samsara", "mcleod", "pcmiler", "tmt", "borderconnect", "litecheck", "gmtransport"],
  ["Cost, market & compliance", "wex", "xpertfuel", "prepass", "dat", "eia", "fmcsa", "contpaqi", "onprem_sql"],
  ["Requested", "argus", "ryder", "cargado", "hotelengine"],
];
export function SourceExplorer({
  filter,
  compact,
  sensitive,
  select,
}: {
  filter: BadgeKind | "";
  compact: boolean;
  sensitive: boolean;
  select: (s: string) => void;
}) {
  const jan = useSession((s) => s.january);
  const sections = groups
    .map(([title, ...ids]) => {
      const sources = ids
        .map((id) => config.systems.find((v) => v.id === id)!)
        .filter((s) => {
          const badges = (jan ? s.badgesAfterJanuary : undefined) ?? s.badges;
          return !compact || !filter || badges.includes(filter);
        });
      return { title, sources };
    })
    .filter((group) => group.sources.length);
  return (
    <div data-testid="system-map" data-demo="system-map" className="reveal">
      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-[1fr_1fr_.9fr]">
        {!sections.length && (
          <Card className="p-4 text-sm text-muted">No matching sources. Change the status or upgrade period.</Card>
        )}
        {sections.map(({ title, sources }) => (
          <div key={title} className={cn("min-w-0 space-y-3", title === "Requested" && "md:col-span-2 xl:col-auto")}>
            <Card className="overflow-hidden">
              <h2 className="flex items-center justify-between border-b border-line bg-panel-2 px-4 py-3 text-sm font-semibold">
                {title}
                <span className="text-xs font-medium text-muted">{sources.length}</span>
              </h2>
              {sources.map((s) => {
                const { id } = s;
                const Icon = categoryIcon(s.category);
                const badges = (jan ? s.badgesAfterJanuary : undefined) ?? s.badges;
                const n = reads.filter((t) => t.system === s.id).length;
                return (
                  <button
                    key={id}
                    data-testid={"node-" + id}
                    onClick={() => select(id)}
                    className={cn(
                      "flex w-full items-center gap-3 border-b border-line px-3.5 py-3 text-left transition last:border-0 hover:bg-accent-soft",
                      filter && !badges.includes(filter) && "opacity-35",
                      jan && s.january && "bg-good-soft",
                      sensitive && s.sensitive && "bg-sim-soft ring-1 ring-sim ring-inset",
                    )}
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-panel-2 text-ink-2">
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-1 text-[13px] font-semibold max-lg:text-[15px]">
                        {s.name}
                        <span className="text-[11px] font-normal text-muted max-lg:shrink-0 max-lg:text-xs">
                          {n
                            ? n + " read" + (n > 1 ? "s" : "")
                            : s.access === "not_connected"
                              ? "No access"
                              : "Scope unknown"}
                        </span>
                      </span>
                      {compact ? (
                        <span
                          className={cn(
                            "mt-0.5 block text-[13px] text-muted",
                            jan && s.january && "text-good",
                            badges.includes("Write-restricted") && "text-warn",
                            sensitive && s.sensitive && "font-medium text-sim",
                          )}
                        >
                          {badges.join(" · ")}
                        </span>
                      ) : (
                        <span className="mt-1 flex flex-wrap gap-1">
                          {badges.map((b) => (
                            <ConnBadge key={b} kind={b} />
                          ))}
                        </span>
                      )}
                    </span>
                    <ChevronRight className="size-3.5 shrink-0 text-muted" />
                  </button>
                );
              })}
            </Card>
            {title === "Requested" && (
              <Card className="p-4">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="font-semibold">Simulation coverage</h2>
                  <SimTag />
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-3">
                  {[
                    [new Set(reads.map((t) => t.system)).size, "Systems modeled"],
                    [reads.length, "Reads"],
                    [writes.length, "Gated actions"],
                  ].map(([n, text]) => (
                    <div key={text}>
                      <div className="text-2xl font-semibold tracking-tight">{n}</div>
                      <div className="text-[11px] text-muted">{text}</div>
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-xs leading-relaxed text-muted">
                  The source labels reflect the architecture shared on the call. LiteCheck and GMTransport still need a
                  use case. Every record here is synthetic.
                </p>
                <Link
                  href="/review#requests"
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-accent max-lg:min-h-11 max-lg:text-sm"
                >
                  Review missing inputs
                  <ArrowRight className="size-3.5" />
                </Link>
              </Card>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function TryRead({ system, close }: { system: SystemConfig; close: () => void }) {
  const role = useSession((s) => s.role);
  const epoch = useSession((s) => s.epoch);
  const tools = reads.filter((t) => t.system === system.id);
  const proposals = writes.filter((t) => t.system === system.id);
  const [id, setId] = useState<string>(tools[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const run = async () => {
    setBusy(true);
    setError(false);
    try {
      const trace = await inspectSource(id, role);
      const state = useSession.getState();
      if (state.epoch === epoch && state.role === role) state.openTrace(trace.id);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  const path = actions[system.id];
  const available =
    path && (role === "ceo" || path[1].startsWith("/directors/operations") || path[1].startsWith("/fleet"));
  const route =
    system.id === "xpertfuel"
      ? ["Xpert Fuel", "McLeod", "Scheduled SQL sync"]
      : system.id === "contpaqi"
        ? ["CONTPAQ i", "Local HR table", "CEO totals"]
        : system.id === "pcmiler"
          ? ["PC Miler", "McLeod", "MCP server"]
          : system.id === "borderconnect"
            ? ["BorderConnect", "Read draft", "Approval required"]
            : [system.name, "MCP server", "Role check"];
  return (
    <div className="space-y-3 border-b border-line p-5">
      {!tools.length ? (
        <p className="flex items-start gap-2 text-sm text-muted">
          <Unplug className="mt-0.5 size-4 shrink-0" />
          {system.access === "not_connected"
            ? "No connector is available. Confirm access and data ownership first."
            : "Confirm the records this system provides before modeling a read."}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 text-[11px] font-medium text-ink-2 max-lg:text-xs">
            {route.map((r, i) => (
              <span className="flex items-center gap-2" key={r}>
                {i > 0 && <ArrowRight className="size-3 text-accent" />}
                {r}
              </span>
            ))}
          </div>
          <div className="rounded-xl border border-line bg-panel-2 p-3">
            <div className="mb-3 flex items-center justify-between text-xs font-semibold">
              <span className="flex items-center gap-1.5">
                <FileSearch className="size-4" />
                Test a read
              </span>
              <SimTag />
            </div>
            <select
              aria-label="Sample read"
              className="mb-2 h-9 w-full rounded-md border border-line bg-panel px-2 text-[13px] max-lg:h-11 max-lg:text-base"
              value={id}
              onChange={(e) => setId(e.target.value)}
            >
              {tools.map((t) => (
                <option value={t.id} key={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
            <code className="block break-all text-[11px] text-muted">{id}</code>
            <Button
              data-testid="system-test"
              disabled={busy}
              className="mt-3 w-full text-xs max-lg:h-11 max-lg:text-[15px]"
              variant="primary"
              onClick={run}
            >
              <Play className="size-3.5" />
              {busy ? "Reading sample…" : "Run as " + config.roles[role].label}
            </Button>
            {error && (
              <p role="alert" className="mt-2 text-xs text-bad">
                Could not read this sample. Try again.
              </p>
            )}
          </div>
          {proposals.length > 0 && (
            <div className="space-y-1.5 text-xs text-muted">
              <div className="flex items-center gap-1.5 font-semibold text-ink-2">
                <LockKeyhole className="size-3.5" />
                Human review required
              </div>
              {proposals.map((t) => (
                <p key={t.id}>{t.label}</p>
              ))}
            </div>
          )}
          {available && (
            <Link
              href={path[1]}
              onClick={close}
              className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline max-lg:min-h-11 max-lg:text-[15px]"
            >
              {path[0]}
              <ArrowUpRight className="size-4" />
            </Link>
          )}
        </>
      )}
    </div>
  );
}

export function DesktopClients({ compact = false }: { compact?: boolean } = {}) {
  const [client, setClient] = useState(0);
  return (
    <Card
      className={cn(
        "mb-4 grid items-center gap-4 p-4 text-xs md:grid-cols-[1fr_auto_1.4fr_auto_1.4fr]",
        compact && "mb-0 border-0 pt-0 text-[13px] shadow-none",
      )}
    >
      <div>
        {!compact && (
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <CircleCheck className="size-4 text-accent" />
            Desktop clients
          </h2>
        )}
        <p className="mt-1 text-muted">
          The diagram links four clients to one MCP server. Desktop apps are shown for context only.
        </p>
      </div>
      <ArrowRight className="hidden size-4 text-muted md:block" />
      <div className="grid grid-cols-2 gap-1.5">
        {config.desktopClients.map(({ name }, i) => (
          <button
            key={name}
            aria-pressed={client === i}
            className={cn(
              "rounded-md border p-2 font-medium max-lg:min-h-11",
              client === i ? "border-accent bg-accent-soft text-accent" : "border-line hover:text-accent",
            )}
            onClick={() => setClient(i)}
          >
            {name}
          </button>
        ))}
      </div>
      <ArrowRight className="hidden size-4 text-muted md:block" />
      <div>
        <p className="font-semibold">{config.desktopClients[client].name} desktop tools</p>
        <p className="mt-1 leading-relaxed text-muted">{config.desktopClients[client].tools.join(" · ")}</p>
        <p className="mt-1.5 text-[11px] leading-relaxed text-muted max-lg:text-xs">
          Microsoft 365 includes Outlook, PowerPoint, Excel, Word, SharePoint and OneDrive. Access varies by client.
        </p>
      </div>
    </Card>
  );
}
