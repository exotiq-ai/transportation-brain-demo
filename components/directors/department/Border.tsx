"use client";

import { ArrowRight, CircleCheck, CircleDashed, FileCheck2, LockKeyhole, Truck } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { describeLoad, DockPacket } from "./BorderPacket";
import { ApprovalCard } from "@/components/approvals/ApprovalCard";
import { ScenarioNote } from "@/components/approvals/ScenarioNote";
import { scenarios } from "@/components/approvals/scenarios";
import { StatusBadge, SystemChip } from "@/components/shared/bits";
import { useCompact } from "@/components/shared/useCompact";
import { Button, Card, SectionTitle, Sheet } from "@/components/ui";
import { manifestPlan } from "@/lib/agents/plans/governance";
import { runPlan } from "@/lib/agents/run";
import { borderDesk } from "@/lib/departmentSelectors";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useSession } from "@/lib/store/session";
import { scheduledProgress } from "@/lib/kpi/department";
import styles from "./Department.module.css";
import { DEMO_NOW, formatDateTime } from "@/lib/time";
import type { Approval } from "@/lib/types";
import { useData } from "@/lib/useData";
import { cn } from "@/lib/utils";
import { columns, Desk, DetailRow, field, MapLink, Metrics, MobileRecords, Row, type Props } from "./Common";

type View = Awaited<ReturnType<typeof borderDesk>>["view"];
type RecordRow = ReturnType<typeof describeLoad>;
const labels = { draft_ready: "Draft ready", accepted: "Accepted", not_started: "Not started" };

function Draft({ row, request }: { row: RecordRow; request?: Approval }) {
  const progress = row.load && scheduledProgress(row.load, DEMO_NOW);
  const [busy, setBusy] = useState(false);
  const role = useSession((s) => s.role);
  const queue = async () => {
    if (busy || !row.ready || request || role !== "ceo") return;
    setBusy(true);
    try {
      const { result } = await runPlan({
        role,
        actor: "emanifest_prep",
        trigger: `Review sample eManifest for ${row.loadId}`,
        plan: manifestPlan(row.loadId),
        instant: true,
      });
      const id = result.facts?.approvalId;
      toast(id ? `${id} queued for simulated review. Nothing was filed.` : "No request created. Check the draft status.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card id="manifest-detail" data-demo="manifest" className={cn("min-w-0 space-y-3 p-4 xl:p-5", styles.detail)}>
      <SectionTitle
        title={row.loadId}
        sub={row.customer}
        right={<StatusBadge status={row.status === "accepted" ? "on_target" : "watch"} label={`Sample · ${labels[row.status]}`} />}
      />
      <div className="space-y-1.5 rounded-lg bg-panel-2 p-3">
        <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
          {row.load?.originHub ?? "Unknown origin"}
          <ArrowRight size={14} className="text-muted" />
          {row.pair}
          {row.country && <span className="ml-auto text-xs font-medium text-muted">{row.country}</span>}
        </div>
        {progress != null && (
          <div className="pt-2.5">
            <div className="mx-3 mb-3 h-0.5 rounded-full bg-line-strong" aria-hidden>
              <div style={{ width: `${progress}%` }} className={cn("relative h-full bg-accent", styles.route)}>
                <span className="absolute -top-[11px] right-0 flex size-6 translate-x-1/2 items-center justify-center rounded-full bg-accent text-accent-ink">
                  <Truck size={14} />
                </span>
              </div>
            </div>
            <p className="text-center text-xs text-muted lg:text-[11px]">
              {Math.round(progress)}% of scheduled time elapsed
            </p>
          </div>
        )}
        <dl className="space-y-1.5">
          <DetailRow label="Driver">
            {row.vehicle?.driver ?? "Unconfirmed"} · {row.unit}
          </DetailRow>
          <DetailRow label="Pickup">{row.load ? `${formatDateTime(row.load.pickupAt)} ET` : "Unknown"}</DetailRow>
          <DetailRow label="Delivery ETA">
            {row.load ? `${formatDateTime(row.load.deliverAt)} ET` : "Unknown"}
          </DetailRow>
          <DetailRow label="Last position">{row.vehicle?.location ?? "No position"}</DetailRow>
        </dl>
        <MapLink unit={row.unit} />
      </div>
      {row.packet && <DockPacket packet={row.packet} />}
      <ol className="space-y-3 text-sm lg:space-y-2.5 lg:text-[13px] text-ink-2">
        {[
          {
            id: "mcleod",
            ok: row.dispatchMatches,
            text: row.dispatchMatches ? "Dispatch details match" : "Check dispatch details",
          },
          {
            id: "samsara",
            ok: row.unitMatches,
            text: row.unitMatches ? "Unit and load match" : "Check unit assignment",
          },
          { id: "borderconnect", ok: row.status !== "not_started", text: `Sample · ${labels[row.status]}` },
        ].map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-2">
            {c.ok ? <CircleCheck size={15} className="text-good" /> : <CircleDashed size={15} className="text-warn" />}
            <span className="mr-auto">{c.text}</span>
            <SystemChip id={c.id} />
          </li>
        ))}
      </ol>
      <div className="border-t border-line pt-3 text-xs text-muted">
        <p>Sample updated {formatDateTime(row.updatedAt)} ET</p>
        {request ? (
          <ul className="mt-3">
            <ApprovalCard a={request} compact />
          </ul>
        ) : row.ready ? (
          <>
            <p className="my-2 flex gap-2 text-ink-2">
              <LockKeyhole size={15} className="shrink-0 text-warn" />
              High risk. Review this sample with the CEO. Nothing will be filed.
            </p>
            <Button disabled={busy} variant="primary" className="w-full max-lg:h-12 max-lg:text-[15px]" onClick={queue}>
              <FileCheck2 size={15} />
              Queue simulation
            </Button>
          </>
        ) : (
          <p className="mt-2 text-ink-2">
            {row.status === "accepted"
              ? "This sample illustrates an accepted filing. No customs confirmation was received."
              : row.status === "not_started"
                ? "The sample has no draft to review."
                : "Resolve the assignment mismatch before reviewing this scenario."}
          </p>
        )}
      </div>
    </Card>
  );
}

function ManifestBoard({ view: manifests, load, gateway }: { view: View; load: string | null; gateway: string | null }) {
  const view = useMemo(() => manifests.map(describeLoad), [manifests]);
  const approvals = useApprovalsStore((s) => s.approvals);
  const requests = new Map(
    approvals
      .filter((a) => a.toolId === "borderconnect.submitManifest")
      .map((a) => [(a.args as { loadId: string }).loadId, a]),
  );
  const compact = useCompact("(max-width: 1023px)");
  const guided = useSession((s) => s.demoStep !== null);
  const [open, setOpen] = useState(!!load && !guided);
  const [query, setQuery] = useState(load && !view.some((r) => r.loadId === load) ? load : "");
  const [status, setStatus] = useState("");
  const [crossing, setCrossing] = useState(() => {
    if (!gateway || load) return "";
    return view.find((r) => r.gatewayId === gateway || r.crossing === gateway)?.crossing ?? "";
  });
  const [issuesOnly, setIssuesOnly] = useState(false);
  // Surface the unqueued draft before the already-queued draft. Keep the board stable as decisions change.
  const [first] = useState(() => load ?? view.find((r) => r.ready && !requests.has(r.loadId))?.loadId);
  const [selected, select] = useState(first);
  const priority = (r: RecordRow) => (r.loadId === first ? 0 : r.ready ? 1 : r.status === "not_started" ? 2 : 3);
  const eligible = view.filter(
    (r) =>
      (!status || r.status === status) &&
      (!crossing || r.crossing === crossing || r.country === crossing) &&
      [r.unit, r.customer, r.loadId, r.pair, r.vehicle?.driver, r.packet?.mode, r.packet?.issue]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const issues = eligible.filter((r) => r.packet?.action);
  const rows = (issuesOnly ? issues : eligible).sort((a, b) => priority(a) - priority(b));
  const row = rows.find((r) => r.loadId === selected) ?? rows[0];
  const clear = () => {
    setStatus("");
    setCrossing("");
    setQuery("");
    setIssuesOnly(false);
  };
  const countries = [
    ["MX", "Mexico"],
    ["CA", "Canada"],
  ].map(([id, name]) => ({
    id,
    name,
    records: view.filter((r) => r.country === id),
  }));
  const draft = row && <Draft key={row.loadId} row={row} request={requests.get(row.loadId)} />;
  const count = (status: RecordRow["status"]) => view.filter((r) => r.status === status).length;
  return (
    <>
      <ScenarioNote scenario={scenarios.filing} />
      <Metrics
        items={[
          [
            "In transit",
            view.length,
            countries.some((c) => c.records.length)
              ? countries.map((c) => c.records.length + " " + c.id).join(" · ")
              : "Cross-border loads",
          ],
          [
            "Drafts ready",
            count("draft_ready"),
            `${view.filter((r) => requests.get(r.loadId)?.status === "pending").length} in approvals`,
          ],
          ["Not started", count("not_started"), "Draft needed", count("not_started") ? "warn" : undefined],
          ["Accepted", count("accepted"), "Sample records"],
        ]}
      />
      <div className={columns}>
        <Card className="min-w-0 overflow-hidden">
          <div className="p-4 xl:p-5">
            <SectionTitle title={`Sample eManifests · ${rows.length}`} right={<SystemChip id="borderconnect" />} />
            <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-2 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              <select
                className={cn(field, "col-span-2 w-full")}
                aria-label="Crossing"
                value={crossing}
                onChange={(e) => setCrossing(e.target.value)}
              >
                <option value="">All crossings · {view.length}</option>
                {countries
                  .filter((c) => c.records.length)
                  .map(({ id, name, records }) => (
                    <optgroup key={id} label={name}>
                      <option value={id}>
                        All {name} · {records.length}
                      </option>
                      {[...new Map(records.map((r) => [r.crossing, r.pair]))]
                        .sort(([a], [b]) => a.localeCompare(b))
                        .map(([gateway, pair]) => (
                          <option key={gateway} value={gateway}>
                            {pair} · {records.filter((r) => r.crossing === gateway).length}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                {[...new Set(view.filter((r) => !r.country).map((r) => r.crossing))].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <input
                type="search"
                className={field}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Find a manifest"
                placeholder={compact ? "Load or driver" : "Load, unit, driver or customer"}
                title="Find a load, unit, driver, gateway or customer"
              />
              <select
                className={field}
                aria-label="Manifest status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">All statuses</option>
                {Object.entries(labels).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 text-sm lg:text-xs">
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-ink-2 lg:min-h-7">
                <input
                  type="checkbox"
                  checked={issuesOnly}
                  onChange={(e) => setIssuesOnly(e.target.checked)}
                  className="size-4 accent-accent max-lg:size-5"
                />
                Dock exceptions only ({issues.length})
              </label>
              {(crossing || status || issuesOnly || query) && (
                <button type="button" onClick={clear} className="font-semibold text-accent">
                  Reset
                </button>
              )}
            </div>
          </div>
          {compact ? (
            <MobileRecords
              key={query + crossing + status + issuesOnly}
              items={rows.map((r) => ({
                id: r.loadId,
                name: r.loadId,
                value: (
                  <span
                    className={cn(
                      r.status === "not_started" ? "text-warn" : r.status === "draft_ready" && "text-accent",
                    )}
                  >
                    {requests.get(r.loadId)?.status === "pending" ? "In review" : labels[r.status]}
                  </span>
                ),
                detail: r.pair,
                note: `Unit ${r.unit} · ${r.load ? formatDateTime(r.load.deliverAt) + " ET" : "No ETA"}${r.packet?.issue ? " · " + r.packet.issue : ""}`,
              }))}
              select={(id) => {
                select(id);
                setOpen(true);
              }}
            />
          ) : (
            <>
              <div className="grid grid-cols-[1fr_1.35fr_0.85fr] items-center gap-2 border-y border-line bg-panel-2 px-4 py-2 text-[11px] font-medium text-muted">
                <span>Load / truck</span>
                <span>Gateway / ETA · ET</span>
                <span className="text-right">Manifest</span>
              </div>
              <div
                key={query + crossing + status + issuesOnly}
                className="max-h-60 sm:max-h-[455px] divide-y divide-line overflow-auto"
              >
                {rows.map((r) => {
                  const request = requests.get(r.loadId);
                  return (
                    <Row
                      detailId="manifest-detail"
                      key={r.loadId}
                      active={row === r}
                      onClick={() => select(r.loadId)}
                      className="grid-cols-[1fr_1.35fr_0.85fr]"
                    >
                      <span className="min-w-0">
                        <strong>{r.loadId}</strong> · {r.unit}
                        <span className="mt-1 block truncate text-muted">{r.customer}</span>
                      </span>
                      <span>
                        {r.pair}
                        <span className="mt-1 block text-muted">
                          {r.load ? formatDateTime(r.load.deliverAt) : "Unknown"}
                        </span>
                      </span>
                      <span
                        className={cn(
                          "text-right text-xs font-medium",
                          r.status === "accepted"
                            ? "text-good"
                            : r.status === "draft_ready"
                              ? "text-accent"
                              : "text-warn",
                        )}
                      >
                        {request?.status === "pending" ? "In review" : labels[r.status]}
                        {r.packet?.issue && <span className="mt-1 block text-[11px] text-warn">{r.packet.issue}</span>}
                        {request && <span className="mt-1 block text-[11px] font-normal text-muted">{request.id}</span>}
                      </span>
                    </Row>
                  );
                })}
              </div>
            </>
          )}
        </Card>
        {row ? (
          compact && !guided ? (
            <Sheet
              open={open}
              onOpenChange={setOpen}
              title="Sample manifest"
              description={`Unit ${row.unit} · ${row.crossing} · ${scenarios.filing.label}`}
            >
              <div className="[&>div]:border-0 [&>div]:shadow-none">{draft}</div>
            </Sheet>
          ) : (
            draft
          )
        ) : (
          <Card className="space-y-3 p-4 text-sm text-muted">
            <p>No matching manifests.</p>
            <Button onClick={clear}>Clear filters</Button>
          </Card>
        )}
      </div>
    </>
  );
}

export function Border({ director }: Props) {
  const { data } = useData("desk:crossborder", borderDesk);
  const params = useSearchParams();
  const load = params.get("load");
  const gateway = params.get("gateway");
  return (
    <Desk
      director={director}
      traceId={data?.traceId}
      sub="Track gateway pairs, check dock records and review sample eManifest drafts."
    >
      {data && <ManifestBoard key={load ?? gateway ?? "all"} view={data.view} load={load} gateway={gateway} />}
    </Desk>
  );
}
