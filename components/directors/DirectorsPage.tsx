"use client";
import { Bot, Brain, Lock, PenLine } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AgentPanel } from "@/components/directors/AgentPanel";
import { Page, RoleNotAllowed } from "@/components/layout/AppShell";
import { StatusBadge, SystemChip } from "@/components/shared/bits";
import { ExceptionRow } from "@/components/shared/ExceptionRow";
import { Card, SectionTitle } from "@/components/ui";
import { config, type DirectorConfig } from "@/lib/config";
import { canSeeDirector } from "@/lib/permissions";
import { useSession } from "@/lib/store/session";
import { SeverityBadge } from "@/components/shared/bits";

export function DirectorsPage() {
  const role = useSession((s) => s.role);
  const exceptions = useSession((s) => s.brain.exceptions);
  const [agent, setAgent] = useState<string | null>(null);
  if (role !== "ceo") return <RoleNotAllowed what="The director org view" />;
  return (
    <Page title="Directors" sub="One AI CEO, one AI director per department, and the agents each director runs. Department names are placeholders until confirmed.">
      <div className="overflow-x-auto pb-4">
        <div className="min-w-[1180px]">
          <div className="flex justify-center">
            <div data-testid="org-ceo" className="w-72 rounded-xl border-2 border-accent bg-panel p-4 text-center">
              <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-accent text-accent-ink"><Brain aria-hidden className="h-5 w-5" /></div>
              <div className="mt-2 text-base font-semibold text-ink">{config.ceoAgent.name}</div>
              <p className="mt-0.5 text-xs text-ink-2">Reads what every director found. Writes the morning brief. Answers the owner.</p>
            </div>
          </div>
          <div className="mx-auto h-6 w-px bg-line-strong" />
          <div className="mx-[8.33%] h-px bg-line-strong" />
          <div className="grid grid-cols-6 gap-3">
            {config.directors.map((d) => {
              const n = exceptions.filter((e) => e.directorSlug === d.slug).length;
              return (
                <div key={d.slug} className="flex flex-col items-center">
                  <div className="h-5 w-px bg-line-strong" />
                  <Link href={`/directors/${d.slug}`} data-testid={`org-${d.slug}`} className="w-full rounded-xl border border-line-strong bg-panel p-3 hover:border-accent">
                    <div className="flex items-start justify-between gap-1"><div className="text-[13px] leading-tight font-semibold text-ink">{d.name}</div>
                      <span className={`rounded px-1 py-0.5 text-[10px] font-semibold ${d.state === "built" ? "bg-good-soft text-good" : "bg-panel-2 text-muted"}`}>{d.state === "built" ? "Built" : "Preview"}</span></div>
                    <div className="mt-1 text-[11px] text-muted">{d.agents.length} agents · {n} open exception{n === 1 ? "" : "s"}</div>
                  </Link>
                  <div className="h-4 w-px bg-line" />
                  <ul className="w-full space-y-1.5">
                    {d.agents.map((a) => (
                      <li key={a.id}>
                        <button type="button" data-testid={`org-agent-${a.id}`} onClick={() => setAgent(a.id)} className="flex w-full items-center gap-1.5 rounded-lg border border-line bg-panel px-2 py-1.5 text-left text-xs text-ink-2 hover:border-accent">
                          <Bot aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted" /><span className="flex-1 truncate">{a.name}</span>
                          {a.restricted && <Lock aria-label="Restricted data" className="h-3 w-3 text-muted" />}
                          {a.canWrite && <PenLine aria-label="Can draft changes for approval" className="h-3 w-3 text-accent" />}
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
        <span className="inline-flex items-center gap-1"><PenLine aria-hidden className="h-3 w-3 text-accent" />Can draft a change. A person must approve it.</span>
        <span className="inline-flex items-center gap-1"><Lock aria-hidden className="h-3 w-3" />Restricted data.</span>
        <span>Every other agent is read only.</span>
      </p>
      <AgentPanel agentId={agent} onClose={() => setAgent(null)} />
    </Page>
  );
}

export function PreviewDirectorPage({ director }: { director: DirectorConfig }) {
  const role = useSession((s) => s.role);
  const exceptions = useSession((s) => s.brain.exceptions).filter((e) => e.directorSlug === director.slug);
  const [agent, setAgent] = useState<string | null>(null);
  if (!canSeeDirector(role, director.slug)) return <RoleNotAllowed what={`The ${director.name} director`} />;
  return (
    <Page title={`${director.name} Director`} sub="What this director would watch, who works for it, and where its data comes from.">
      <div data-testid="preview-ribbon" className="mb-5 rounded-lg border border-dashed border-line-strong bg-panel-2 px-4 py-2.5 text-sm font-semibold text-ink-2">Preview. Built out after Operations.</div>
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="p-4">
          <h2 className="text-sm font-semibold text-ink">KPIs it would own</h2>
          <ul className="mt-2 space-y-1.5 text-sm text-ink-2">{director.kpis.map((x) => <li key={x} className="flex items-center justify-between gap-2 rounded-md border border-line px-2.5 py-1.5"><span>{x}</span><span className="text-[11px] text-muted">Not built</span></li>)}</ul>
        </Card>
        <Card className="p-4">
          <h2 className="text-sm font-semibold text-ink">Agents</h2>
          <ul className="mt-2 space-y-1.5">
            {director.agents.map((a) => (
              <li key={a.id}><button type="button" onClick={() => setAgent(a.id)} className="w-full rounded-md border border-line px-2.5 py-1.5 text-left hover:border-accent">
                <div className="flex items-center gap-1.5 text-sm font-medium text-ink"><Bot aria-hidden className="h-3.5 w-3.5 text-accent" />{a.name}{a.restricted && <Lock aria-hidden className="h-3 w-3 text-muted" />}</div>
                <p className="text-xs text-ink-2">{a.watches}</p></button></li>
            ))}
          </ul>
        </Card>
        <Card className="p-4">
          <h2 className="text-sm font-semibold text-ink">Source systems</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">{director.systems.map((s) => <SystemChip key={s} id={s} />)}</div>
          <Link href="/systems" className="mt-3 inline-block text-xs font-semibold text-accent hover:underline">See them on the System Map</Link>
        </Card>
      </div>
      {exceptions.length > 0 && (
        <section className="mt-6">
          <SectionTitle title="Flagged overnight" sub="These came from real tool calls in the simulated data. Explain shows the work." />
          <Card><ul className="divide-y divide-line">{exceptions.map((e) => <ExceptionRow key={e.id} e={e} showDirector={false} />)}</ul></Card>
        </section>
      )}
      {director.sampleExceptions && (
        <section className="mt-6">
          <SectionTitle title="Sample exceptions" sub="Static examples of what this director would flag. Not computed." />
          <Card><ul className="divide-y divide-line">{director.sampleExceptions.map((e) => (
            <li key={e.title} className="grid grid-cols-[84px_1fr_auto] items-start gap-3 px-4 py-3"><SeverityBadge severity={e.severity} /><div><div className="text-sm font-semibold text-ink">{e.title}</div><p className="mt-0.5 text-[13px] text-ink-2">{e.summary}</p></div><span className="rounded bg-panel-2 px-1.5 py-0.5 text-[10px] font-semibold text-muted">Static sample</span></li>
          ))}</ul></Card>
        </section>
      )}
      <div className="mt-6"><StatusBadge status="watch" label="Preview page. No depth is faked here." /></div>
      <AgentPanel agentId={agent} onClose={() => setAgent(null)} />
    </Page>
  );
}
