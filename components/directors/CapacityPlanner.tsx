"use client";
import { ArrowRight, ArrowRightLeft, Check, ChevronRight, FileSearch, RotateCcw, Wrench } from "lucide-react";
import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { toast } from "sonner";
import { SystemChip, StatusBadge } from "@/components/shared/bits";
import { Button, Skeleton } from "@/components/ui";
import { config } from "@/lib/config";
import { activeProposal, loadShop, proposeCapacity, type TransferArgs } from "@/lib/dispatch";
import { pct } from "@/lib/format";
import type { CapacityPoint } from "@/lib/kpi/derive";
import { capacityScenario, type CapacityChoices } from "@/lib/kpi/dispatch";
import type { Dashboard } from "@/lib/selectors";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useSession } from "@/lib/store/session";
import { formatDate } from "@/lib/time";
import { useData } from "@/lib/useData";
import { cn } from "@/lib/utils";
import styles from "./Dispatch.module.css";

const target = config.kpis.workforce105.target;
const empty: CapacityChoices = { units: [], transfers: {} };

function Planner({ d, short }: { d: Dashboard; short: CapacityPoint }) {
  const { data } = useData(`shop:${short.hubId}`, (role) => loadShop(role, short.hubId));
  const [draft, setDraft] = useState<CapacityChoices>(empty);
  const [busy, setBusy] = useState(false);
  const existing = useApprovalsStore((s) => activeProposal(s.approvals, short));
  const openTrace = useSession((s) => s.openTrace);
  const role = useSession((s) => s.role);
  if (!data) return <Skeleton className="mb-6 h-80" />;
  const points = d.workforce.points;
  const args = existing?.args as TransferArgs | undefined;
  const choices = args ? {
    units: args.returnUnits ?? [],
    transfers: Object.fromEntries(args.sources.map((s) => [config.hubs.find((h) => h.name === s.hub)?.id, s.loads])),
  } : draft;
  const plan = capacityScenario(points, short, data.workOrders, choices);
  const autoBalance = () => setDraft(capacityScenario(points, short, data.workOrders).selection);
  const locked = !!existing || busy;
  const submit = async () => {
    if (locked || !plan.balanced) return;
    setBusy(true);
    try {
      const id = await proposeCapacity(role, short, choices);
      toast(`${id} queued for review. No dispatch or shop changes were sent.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to queue the plan.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div data-demo="capacity" data-testid="workforce-gap" className="mb-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex flex-wrap items-center gap-2 text-base font-semibold tracking-tight text-ink">
            {short.hub} capacity plan <StatusBadge status={plan.balanced ? "on_target" : plan.excess ? "watch" : short.status}
              label={plan.balanced ? "Balanced scenario" : plan.excess ? "Excess capacity" : `${plan.remaining} slots short of ${target}%`} />
          </h3>
          <p className="mt-1 text-xs text-ink-2">
            {short.rostered} drivers on roster · {short.timeOff} on leave · {short.hosLimited} with limited hours · {short.trucksInShop} trucks in the shop
          </p>
        </div>
        {existing ? (
          <div className="flex items-center gap-3">
            <Button size="sm" onClick={() => existing.traceId && openTrace(existing.traceId)}><FileSearch size={14} />Evidence</Button>
            <Link className="inline-flex items-center gap-1 text-sm font-medium text-accent" href="/approvals">{existing.id} · {existing.status === "approved" ? "Approved" : "Pending review"} <ChevronRight size={15} /></Link>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button disabled={locked} variant="ghost" onClick={() => setDraft(empty)}><RotateCcw size={14} />Reset plan</Button>
            <Button disabled={locked} onClick={autoBalance} data-testid="balance-plan" variant="primary"><ArrowRightLeft size={15} />Auto-balance</Button>
          </div>
        )}
      </div>

      <div className="grid items-center gap-4 rounded-xl border border-line bg-panel-2 px-4 py-3 md:grid-cols-[auto_minmax(0,1fr)_auto] md:gap-7" aria-live="polite">
        <div>
          <div className="text-xs text-muted">Coverage · {d.workforce.weeks[0].label}</div>
          <div className="flex items-center gap-2 text-xl font-semibold tracking-tight">
            {pct(short.pct)}<ArrowRight className="text-muted" size={16} />
            <span data-testid="coverage-projection" className={plan.balanced ? "text-good" : plan.excess ? "text-warn" : "text-ink-2"}>{pct(plan.projected)}</span>
          </div>
        </div>
        <div>
          <div className="mb-2 flex flex-wrap justify-between gap-2 text-xs">
            <span className="font-medium">{plan.projectedLoads} slots / {short.demandLoads} contracted loads</span>
            <span className={cn("font-semibold", plan.balanced ? "text-good" : "text-warn")}>
              {plan.remaining ? `${plan.remaining} slots to target` : plan.excess ? `${plan.excess} excess slots · idle cost risk` : "Gap closed"}
            </span>
          </div>
          <div className="flex h-2 overflow-hidden rounded-full bg-line">
            <span className={cn("rounded-full motion-safe:transition-[width,background-color] motion-safe:duration-500", plan.balanced ? "bg-good" : plan.excess ? "bg-warn" : "bg-accent")} style={{ width: `${plan.filledPct}%` }} />
          </div>
        </div>
        <div>
          <div className="text-xs text-muted">Fleet projection</div>
          <div className="text-xl font-semibold tracking-tight">{pct(plan.fleet)} <span className="text-xs font-normal tracking-normal text-muted">/ {target}%</span></div>
        </div>
      </div>
      <div className="my-5 grid gap-6 lg:grid-cols-2">
        <div>
          <div className="flex items-center justify-between gap-1">
            <h4 className="text-sm font-semibold">Borrow spare capacity</h4><SystemChip id="mcleod" />
          </div>
          <p className="mt-1 mb-3 text-xs text-muted">{plan.available} slots available without taking any hub below {target}%.</p>
          <div className="space-y-1">
            {plan.sources.map((s) => (
              <label key={s.hubId} className="grid grid-cols-[66px_minmax(0,1fr)_38px_48px] items-center gap-2 py-1 text-xs">
                <span className="font-medium">{s.hub}</span>
                <input className={cn(styles.slider, !s.spare && "grayscale")}
                  style={{ "--fill": `${s.spare ? s.loads / s.spare * 100 : 0}%` } as CSSProperties} type="range" step={1}
                  aria-label={`Borrow slots from ${s.hub}`} min={0} max={s.spare || 1} value={s.loads} disabled={!s.spare || locked}
                  onChange={(e) => setDraft({ ...draft, transfers: { ...draft.transfers, [s.hubId]: e.target.valueAsNumber } })} />
                <span className="text-right text-muted"><b className="font-semibold text-ink">{s.loads}</b> / {s.spare}</span>
                <span className={cn("text-right font-medium", s.loads && "text-accent")} title={`After transfer, from ${pct(s.pct)}`}>{pct(s.after)}</span>
              </label>
            ))}
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between gap-1">
            <h4 className="text-sm font-semibold">Model early releases</h4><SystemChip id="tmt" />
          </div>
          <p className="mt-1 mb-3 text-xs text-muted">Assume shop clearance by Monday at {short.loadsPerDriver} loads per driver.</p>
          <div className="divide-y divide-line rounded-lg border border-line">
            {plan.candidates.map((order) => {
              const checked = choices.units.includes(order.unit);
              return (
                <label key={order.id} className={cn("flex items-center gap-3 px-3 py-2.5 first:rounded-t-lg last:rounded-b-lg", checked && "bg-accent-soft", !locked && "cursor-pointer hover:bg-panel-2")}>
                  <input type="checkbox" className="size-4 accent-accent" disabled={locked} checked={checked} aria-label={`Model clearance for unit ${order.unit}`}
                    onChange={() => setDraft({ ...draft, units: checked ? draft.units.filter((u) => u !== order.unit) : [...draft.units, order.unit] })} />
                  <span className="font-mono text-xs font-semibold">{order.unit}</span>
                  <span className="flex-1 text-xs text-ink-2">{order.type}</span>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-muted"><Wrench size={12} />Due {formatDate(order.expectedBackAt!)}</span>
                </label>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-muted">Estimates round down to whole loads. Maintenance must confirm release dates.</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <div className="text-xs">
          <div className="font-semibold text-ink">{plan.incoming} borrowed slots + {plan.restored} restored by the shop</div>
          <div className="mt-1 text-ink-2">
            {existing ? "This is a proposed schedule. No assignments or work orders have changed."
              : plan.excess ? "Return excess capacity to the lending hubs before requesting approval."
              : plan.balanced ? "Confirm routes, hours and release dates before dispatch."
              : "Use Auto-balance to cover the gap with the fewest early releases."}
          </div>
        </div>
        {!existing && <Button onClick={submit} disabled={!plan.balanced || busy} data-testid="propose-capacity" variant={plan.balanced ? "primary" : "outline"}>
          {plan.balanced && <Check size={15} />}{busy ? "Checking availability…" : "Queue for approval"}
        </Button>}
      </div>
    </div>
  );
}

export function CapacityPlanner({ d }: { d: Dashboard }) {
  const { points, weeks } = d.workforce;
  const short = points.filter((p) => p.weekOffset === 1 && p.gapLoads).sort((a, b) => a.pct - b.pct)[0];
  return (
    <>
      {short && <Planner d={d} short={short} />}
      <h3 className="mb-1 text-sm font-semibold">Four-week outlook</h3>
      <p className="mb-3 text-xs text-muted">Scheduled capacity / demand · Capacity above {target}% may sit idle. This forecast excludes proposed changes.</p>
      <div className="overflow-auto rounded-lg border border-line">
        <table data-testid="workforce-grid" className="w-full text-xs">
          <thead className="bg-panel-2 text-muted">
            <tr><th className="px-3 py-2 text-left font-medium">Hub</th>{weeks.map((w) => <th key={w.offset} className="px-3 py-2 text-right font-medium whitespace-nowrap">{w.label}</th>)}</tr>
          </thead>
          <tbody>
            {config.hubs.map((h) => (
              <tr key={h.id} className="border-t border-line">
                <th className="px-3 py-2 text-left font-medium">{h.name}</th>
                {weeks.map((w) => {
                  const p = points.find((x) => x.hubId === h.id && x.weekOffset === w.offset)!;
                  return (
                    <td key={w.offset} className={cn("border-l border-line px-3 py-2 text-right whitespace-nowrap", p.gapLoads && "bg-bad-soft text-bad")}>
                      <span className="mr-3 text-[11px] text-ink-2">{p.capacityLoads} / {p.demandLoads}</span>
                      <span className="inline-block min-w-[52px] font-semibold">{pct(p.pct)}</span>
                      <span className="sr-only">{p.gapLoads ? "Below target" : "Meets target"}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
