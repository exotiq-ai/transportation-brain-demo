"use client";
import Link from "next/link";
import { ArrowUpRight, ChevronRight, LockKeyhole, Route } from "lucide-react";
import { ConnBadge } from "@/components/shared/bits";
import { Button, Sheet } from "@/components/ui";
import { directorBySlug, type SystemConfig } from "@/lib/config";
import { canSeeDirector } from "@/lib/permissions";
import { useSession } from "@/lib/store/session";
import { badgesOf, clients, dashedTool, findSource, type Point } from "./architecture";
import { TryRead } from "./SourceExplorer";
import { SystemMark } from "./SystemMark";
import { lobeLicense } from "./brandAssets";

const access: Record<SystemConfig["access"], string> = {
  read: "Read",
  via_mcleod: "Read through McLeod",
  write_restricted: "Read only. Writes require approval.",
  not_connected: "Not connected",
};
const descriptions: Record<string, string> = {
  mcp: "The Model Context Protocol server connects the source systems on the left to four desktop clients on the right. Each client also has its own set of office tools. Those connections are shown for context.",
  sync: "A scheduled process copies the Xpert Fuel compliance report into the local SQL database. Dispatch also reaches Xpert Fuel through McLeod.",
  hr: "A CONTPAQ i payroll report feeds a local HR table. The December map limits the daily copy to Payroll. Both demo roles are excluded.",
  data: "The proposed data layer gives every workspace a common set of definitions. Deadhead uses the same calculation in the brief, Operations and chat.",
  gateway:
    "The proposed gateway checks the role and records each call. The simulation denies payroll to both demo roles and sends eManifest requests to a person for review.",
  ceo: "The proposed executive assistant gathers the director reports available to your role. Every answer links to its sources.",
  "p-owner": "The CEO can review all departments, approvals and audit records.",
  "p-leaders": "The VP sees Operations and its approval queue. Other departments and payroll are restricted.",
};
function MarkLink({ id, name, onClick }: { id: string; name: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-12 w-full items-center gap-3 border-b border-line text-left text-sm font-medium last:border-0 hover:text-accent"
    >
      <SystemMark id={id} size={23} />
      {name}
      <ChevronRight className="ml-auto size-4 text-muted" />
    </button>
  );
}

export function MapDetails({
  item,
  select,
  follow,
}: {
  item: Point | undefined;
  select: (id: string) => void;
  follow: (id: string) => void;
}) {
  const role = useSession((s) => s.role);
  const january = useSession((s) => s.january);
  const id = item?.id.replace(/^tools-/, "") ?? "";
  const source = findSource(id);
  const client = clients.find((c) => c.name === id);
  const department = item?.kind === "director" ? directorBySlug(id.slice(2)) : undefined;
  const allowed = department && canSeeDirector(role, department.slug);
  const path = source?.access === "not_connected" ? "requested" : id;
  const title = source?.name ?? item?.title ?? "";
  const sub = source
    ? source.category + (source.categoryConfirmed ? "" : " · Unconfirmed")
    : client
      ? "Desktop client · Diagram only"
      : item?.kind === "layer"
        ? "Proposed architecture"
        : item?.sub;
  return (
    <Sheet
      open={!!item}
      onOpenChange={(v) => {
        if (!v) select("");
      }}
      title={title}
      description={sub}
      testId="system-panel"
      width="max-w-md"
    >
      <div className="px-5 py-4 text-sm leading-relaxed">
        {source && (
          <div className="flex flex-wrap items-center gap-2" data-testid="panel-badges">
            <SystemMark id={id} size={26} />
            {badgesOf(source, january).map((b) => (
              <ConnBadge key={b} kind={b} />
            ))}
          </div>
        )}
        {descriptions[id] && <p className="text-ink-2">{descriptions[id]}</p>}
        {id === "mcp" && (
          <>
            <div className="mt-4 divide-y divide-line border-y border-line">
              {clients.map((c) => (
                <MarkLink key={c.name} id={c.name} name={c.name} onClick={() => select(c.name)} />
              ))}
            </div>
            <p className="mt-4 text-xs text-muted">
              A dashed connection marks the restricted filing path or a scheduled report. Requested systems have no
              active links.
            </p>
            <details className="mt-3 text-xs text-muted">
              <summary className="cursor-pointer py-2 font-semibold text-ink-2">Diagram and logo credits</summary>
              <p>
                Operational marks come from the supplied diagram. Client marks come from Lobe Icons. Box, Chrome,
                Spotify and Microsoft use SVG Logos by Gilbarbara. Office icons come from Microsoft. All marks belong to
                their respective owners.
              </p>
              <p className="mt-2 whitespace-pre-line">{lobeLicense}</p>
            </details>
          </>
        )}
        {client && (
          <>
            <div className="flex items-center gap-3 rounded-xl bg-panel-2 p-3">
              <SystemMark id="mcp" size={25} /> MCP Server <ChevronRight size={15} className="text-muted" />{" "}
              <SystemMark id={id} size={23} />
              {id}
            </div>
            <h3 className="mt-5 flex items-center gap-2 font-semibold">
              <SystemMark id="Microsoft 365" size={19} />
              Microsoft 365
            </h3>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {client.office.map((t) => (
                <span key={t} className="flex items-center gap-2 py-1">
                  <SystemMark id={t} size={22} />
                  {t}
                </span>
              ))}
            </div>
            {client.tools.length > 0 && (
              <>
                <h3 className="mt-5 font-semibold">Other desktop tools</h3>
                <div className="mt-2 divide-y divide-line">
                  {client.tools.map((t) => (
                    <div key={t} className="flex items-center gap-2 py-2">
                      <SystemMark id={t} size={21} />
                      {t}
                      {dashedTool(client.name, t) && (
                        <span className="ml-auto text-xs text-muted">Dashed link on diagram</span>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
            <p className="mt-3 text-xs text-muted">
              The tools shown belong to this client’s branch of the original diagram. The demo does not access desktop
              accounts.
            </p>
          </>
        )}
        {(client || source || item?.kind === "report") && (
          <Button className="mt-3 w-full" data-testid="show-map-path" onClick={() => follow(path)}>
            <Route size={16} />
            {path === "requested" ? "Show requests" : "Show connection path"}
          </Button>
        )}
        {(id === "sync" || id === "hr") && (
          <div className="mt-4">
            {["onprem_sql", id === "sync" ? "xpertfuel" : "contpaqi"].map((key) => (
              <MarkLink key={key} id={key} name={findSource(key)!.name} onClick={() => select(key)} />
            ))}
          </div>
        )}
        {department && (
          <>
            <p>{department.agents.map((a) => a.name).join(" · ")}</p>
            {allowed ? (
              <Link
                href={"/directors/" + department.slug}
                className="mt-4 inline-flex items-center gap-2 font-semibold text-accent"
              >
                Open department
                <ArrowUpRight size={15} />
              </Link>
            ) : (
              <p className="mt-4 flex items-center gap-2 text-muted">
                <LockKeyhole size={15} />
                Requires the CEO role
              </p>
            )}
          </>
        )}
        {["ceo", "p-owner", "p-leaders"].includes(id) && (
          <Link
            className="mt-3 inline-flex items-center gap-1 font-semibold text-accent"
            href={id === "p-leaders" ? "/directors/operations" : "/"}
          >
            {id === "p-leaders" ? "Open Operations" : "Open my brief"}
            <ArrowUpRight size={15} />
          </Link>
        )}
      </div>
      {source && (
        <>
          <TryRead key={id + role} system={source} close={() => select("")} />
          <dl className="space-y-4 px-5 py-5 text-sm text-ink-2">
            {[
              ["What it holds", source.holds],
              ["Access", access[source.access] + (source.onPrem ? " On-premises." : "")],
              ["KPIs that depend on it", source.kpis.join(", ") || "None yet."],
              ["Directors that use it", source.directors.map((d) => directorBySlug(d)?.name).join(", ") || "None yet."],
              ["What changes in January", source.january ?? "Nothing expected."],
              ["Limited today", Object.values(source.degradedTools ?? {}).join(" ")],
            ]
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">{label}</dt>
                  <dd className="mt-0.5">{value}</dd>
                  {label === "What it holds" && source.note && <dd className="mt-1 text-xs">{source.note}</dd>}
                </div>
              ))}
          </dl>
        </>
      )}
    </Sheet>
  );
}
