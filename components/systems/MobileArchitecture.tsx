"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, ChevronRight, LockKeyhole } from "lucide-react";
import { Card } from "@/components/ui";
import { config, directorBySlug, type BadgeKind, type SystemConfig } from "@/lib/config";
import { canSeeDirector } from "@/lib/permissions";
import { useSession } from "@/lib/store/session";
import { cn } from "@/lib/utils";
import { DesktopClients } from "./SourceExplorer";

function Stage({
  title,
  description,
  onClick,
  href,
  proposed = false,
}: {
  title: string;
  description: string;
  onClick?: () => void;
  href?: string;
  proposed?: boolean;
}) {
  const cls = "relative flex w-full items-center gap-3 px-4 py-3 text-left active:bg-panel-2";
  const body = (
    <>
      <span aria-hidden className="relative flex w-3 shrink-0 self-stretch items-center justify-center">
        <span className={cn("absolute -top-3 w-px bg-line-strong", href ? "bottom-1/2" : "-bottom-3")} />
        <span className="relative size-2.5 rounded-full border-2 border-muted bg-panel" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center justify-between gap-1 text-[15px] font-semibold">
          {title}
          {proposed && <span className="text-xs font-medium text-muted">Proposed</span>}
        </span>
        <span className="mt-0.5 block text-[13px] text-muted">{description}</span>
      </span>
      {href ? <ArrowUpRight size={16} className="text-muted" /> : <ChevronRight size={16} className="text-muted" />}
    </>
  );
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  );
}

function Output({ source }: { source: SystemConfig }) {
  const role = useSession((s) => s.role);
  const departments = source.directors.flatMap((slug) => directorBySlug(slug) ?? []);
  return (
    <div className="border-t border-line">
      <Stage title={config.ceoAgent.name} description="View the brief for your role" href="/" />
      <div className="border-t border-line p-4">
        <h3 className="mb-2 text-[15px] font-semibold">Department access</h3>
        {!departments.length && <p className="text-[13px] text-muted">No departments assigned yet.</p>}
        {departments.map((d) =>
          canSeeDirector(role, d.slug) ? (
            <Link
              key={d.slug}
              href={`/directors/${d.slug}`}
              className="flex min-h-11 items-center justify-between gap-3 text-[15px] font-medium text-accent"
            >
              {d.name}
              <ArrowUpRight size={16} />
            </Link>
          ) : (
            <p key={d.slug} className="flex min-h-11 items-center justify-between gap-3 text-sm text-muted">
              {d.name}
              <LockKeyhole aria-label="Restricted" size={16} />
            </p>
          ),
        )}
        <p className="mt-2 text-[13px] text-muted">
          Owner access includes all departments. The VP role opens Operations.
        </p>
      </div>
    </div>
  );
}

/** A single readable path replaces the zoomed-out node graph on phones. */
export function MobileArchitecture({
  filter,
  sensitivity,
  select,
}: {
  filter: BadgeKind | "";
  sensitivity: boolean;
  select: (id: string) => void;
}) {
  const january = useSession((s) => s.january);
  const [id, setId] = useState("mcleod");
  const statuses = (s: SystemConfig) => (january && s.badgesAfterJanuary ? s.badgesAfterJanuary : s.badges);
  const options = config.systems.filter((s) => !filter || filter === "Proposed" || statuses(s).includes(filter));
  const source = options.find((s) => s.id === id) ?? options[0];
  return (
    <div data-demo="system-map" data-testid="system-map" className="space-y-4">
      {source ? (
        <Card className="overflow-hidden">
          <div className="border-b border-line px-4 pt-4 pb-3">
            <label className="block text-[15px] font-semibold">
              Follow a source
              <select
                className="mt-2 h-11 w-full rounded-lg border border-line-strong bg-panel px-3 text-base font-normal"
                value={source.id}
                onChange={(e) => setId(e.target.value)}
              >
                {options.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              data-testid={`node-${source.id}`}
              onClick={() => select(source.id)}
              className="flex min-h-11 w-full items-center justify-between gap-3 pt-2 text-left text-[13px]"
            >
              <span
                className={cn(
                  "text-ink-2",
                  january && source.january && "text-good",
                  sensitivity && source.sensitive && "font-semibold text-warn",
                )}
              >
                {statuses(source).join(" · ")}
              </span>
              <span className="inline-flex items-center gap-1 font-medium text-accent">
                Inspect
                <ChevronRight size={14} />
              </span>
            </button>
          </div>
          {source.access === "not_connected" ? (
            <p className="p-4 text-sm text-muted">This source is still requested. No records enter the system.</p>
          ) : !source.categoryConfirmed ? (
            <p className="p-4 text-sm text-muted">
              The source is connected. Its purpose and the records it provides still need confirmation.
            </p>
          ) : (
            <>
              {source.access === "via_mcleod" && (
                <Stage title="McLeod" description="Provides access to this source" onClick={() => select("mcleod")} />
              )}
              {source.id === "xpertfuel" && (
                <Stage
                  title="On-prem SQL"
                  description="Stores scheduled fuel plan reports"
                  onClick={() => select("onprem_sql")}
                />
              )}
              <div className="divide-y divide-line">
                <Stage
                  title="Data layer"
                  proposed
                  description={source.kpis.length ? source.kpis.join(" · ") : "Standardizes the source records"}
                  onClick={() => select("data")}
                />
                <Stage
                  title="Gateway"
                  proposed
                  description={
                    source.sensitive ? "Restricted records and role checks" : "Role checks, approvals and audit history"
                  }
                  onClick={() => select("gateway")}
                />
              </div>
              <Output source={source} />
            </>
          )}
        </Card>
      ) : (
        <Card className="p-4 text-sm text-muted">No matching sources. Change the status or upgrade period.</Card>
      )}
      <details className="group rounded-xl border border-line bg-panel">
        <summary className="flex min-h-12 list-none items-center justify-between px-4 text-[15px] font-semibold">
          Desktop clients
          <ChevronRight size={16} className="text-muted group-open:rotate-90" />
        </summary>
        <DesktopClients compact />
      </details>
    </div>
  );
}
