"use client";
import { ArrowUpRight, Workflow, Building2, Lock, PenLine } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AgentPanel } from "@/components/directors/AgentPanel";
import { Page, RoleNotAllowed } from "@/components/layout/AppShell";
import { config } from "@/lib/config";
import { useSession } from "@/lib/store/session";

export function DirectorsPage() {
  const role = useSession((s) => s.role);
  const exceptions = useSession((s) => s.brain.exceptions);
  const [agent, setAgent] = useState<string | null>(null);
  if (role !== "ceo") return <RoleNotAllowed what="The director org view" />;
  return (
    <Page
      title="Directors"
      sub="Open a department to review its results or select an agent to inspect the records behind its findings."
    >
      <div className="overflow-x-auto pb-4">
        <div className="w-full">
          <div className="flex justify-center">
            <div data-testid="org-ceo" className="max-sm:w-full sm:w-72 rounded-xl border border-line-strong bg-panel p-4 text-center">
              <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-panel-2 text-ink-2">
                <Building2 aria-hidden className="h-5 w-5" />
              </div>
              <div className="mt-2 text-base font-semibold text-ink">{config.ceoAgent.name}</div>
              <p className="mt-0.5 text-xs text-ink-2">
                Reads what every director found. Writes the morning brief. Answers the owner.
              </p>
            </div>
          </div>
          <div className="mx-auto h-6 w-px bg-line-strong" />
          <div className="mx-[8.33%] hidden h-px bg-line-strong 2xl:block" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 2xl:gap-3">
            {config.directors.map((d) => {
              const n = exceptions.filter((e) => e.directorSlug === d.slug).length;
              return (
                <div key={d.slug} className="flex flex-col items-center">
                  <div className="hidden h-5 w-px bg-line-strong 2xl:block" />
                  <Link
                    href={`/directors/${d.slug}`}
                    data-testid={`org-${d.slug}`}
                    className="w-full rounded-xl max-sm:rounded-b-none border border-line bg-panel p-3 hover:border-accent"
                  >
                    <div className="flex items-start justify-between gap-1">
                      <div className="text-[13px] max-sm:text-base leading-tight font-semibold text-ink">{d.name}</div>
                      <ArrowUpRight aria-hidden className="size-4 shrink-0 text-accent" />
                    </div>
                    <div className="mt-1 text-[11px] max-sm:text-[13px] text-muted">
                      {d.agents.length} agents · {n} open exception{n === 1 ? "" : "s"}
                    </div>
                  </Link>
                  <div className="hidden sm:block h-4 w-px bg-line" />
                  <ul className="w-full sm:space-y-1.5 max-sm:divide-y max-sm:divide-line max-sm:rounded-b-xl max-sm:bg-panel max-sm:border max-sm:border-line max-sm:border-t-0 max-sm:px-3">
                    {d.agents.map((a) => (
                      <li key={a.id}>
                        <button
                          type="button"
                          data-testid={`org-agent-${a.id}`}
                          onClick={() => setAgent(a.id)}
                          className="flex w-full items-center gap-1.5 sm:rounded-lg sm:border border-line bg-panel sm:px-2 py-1.5 text-left text-xs text-ink-2 max-sm:min-h-12 max-sm:text-sm max-sm:gap-2 hover:border-accent"
                        >
                          <Workflow aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted" />
                          <span className="min-w-0 flex-1">{a.name}</span>
                          {a.restricted && <Lock aria-label="Restricted data" className="h-3 w-3 text-muted" />}
                          {a.canWrite && (
                            <PenLine aria-label="Can draft changes for approval" className="h-3 w-3 text-accent" />
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1">
          <PenLine aria-hidden className="h-3 w-3 text-accent" />
          Can draft a change. A person must approve it.
        </span>
        <span className="inline-flex items-center gap-1">
          <Lock aria-hidden className="h-3 w-3" />
          Restricted data.
        </span>
        <span>Every other agent is read only.</span>
      </p>
      <AgentPanel agentId={agent} onClose={() => setAgent(null)} />
    </Page>
  );
}
