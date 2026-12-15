"use client";
import { ArrowUp, Brain, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AnswerTableView, DeniedCard, LinksRow, RichText, SimTag, SystemChip } from "@/components/shared/bits";
import { askBrain } from "@/lib/actions";
import { suggestions } from "@/lib/agents/intents";
import { t } from "@/lib/i18n/en";
import { roleLabel } from "@/lib/permissions";
import { useAuditStore } from "@/lib/store/audit";
import { useSession, type ChatMessage } from "@/lib/store/session";
import { cn } from "@/lib/utils";

function BrainMessage({ m, onNavigate }: { m: ChatMessage; onNavigate?: () => void }) {
  const trace = useAuditStore((s) => (m.traceId ? s.traces[m.traceId] : undefined));
  const openTrace = useSession((s) => s.openTrace);
  const done = m.status === "done";
  return (
    <div data-testid="brain-message" data-status={m.status} className="flex gap-2.5">
      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink"><Brain aria-hidden className="h-4 w-4" /></div>
      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="text-[11px] text-muted">Answering as {roleLabel(m.role)}</div>
        {m.chips && m.chips.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Systems called">
            {m.chips.map((c, i) => (
              <li key={i} className="inline-flex items-center gap-1 rounded-md border border-line bg-panel px-1 py-0.5">
                <SystemChip id={c.system} className="border-0 bg-transparent px-0.5" />
                <code className="font-mono text-[10px] text-muted">{c.toolId.split(".")[1]}</code>
                {!c.status ? <Loader2 aria-label="running" className="h-3 w-3 animate-spin text-muted" />
                  : <span className={cn("rounded px-1 text-[10px] font-semibold", c.status === "ok" ? "text-good" : c.status === "denied" ? "text-ink" : c.status === "queued_for_approval" ? "text-accent" : "text-warn")}>
                      {c.status === "ok" ? "ok" : c.status === "queued_for_approval" ? "held" : c.status}
                    </span>}
              </li>
            ))}
          </ul>
        )}
        {m.status === "thinking" && !m.chips?.length && <div className="flex items-center gap-2 text-sm text-muted"><Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" />Thinking</div>}
        {m.text && <RichText text={m.text} />}
        {done && trace?.denied && <DeniedCard denied={trace.denied} />}
        {done && trace?.table && <AnswerTableView table={trace.table} />}
        {done && trace?.links && <LinksRow links={trace.links} onNavigate={onNavigate} />}
        {done && m.traceId && (
          <div className="flex items-center gap-2">
            <button type="button" data-testid="show-work" onClick={() => openTrace(m.traceId!)} className="text-xs font-semibold text-accent underline-offset-2 hover:underline">{t.actions.showWork}</button>
            <SimTag />
          </div>
        )}
      </div>
    </div>
  );
}

export function AskPanel({ onNavigate, compact }: { onNavigate?: () => void; compact?: boolean }) {
  const chat = useSession((s) => s.chat);
  const role = useSession((s) => s.role);
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const busy = chat.some((m) => m.from === "brain" && m.status !== "done");
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [chat]);
  const submit = (q: string) => { if (!busy && q.trim()) { setText(""); void askBrain(q); } };
  const chips = (
    <div className="flex flex-wrap gap-1.5" data-testid="suggestions">
      {suggestions.map((q) => (
        <button key={q} type="button" disabled={busy} onClick={() => submit(q)}
          className="rounded-full border border-line-strong bg-panel px-2.5 py-1 text-left text-xs text-ink-2 hover:border-accent hover:text-accent disabled:opacity-50">{q}</button>
      ))}
    </div>
  );
  return (
    <div data-testid="ask-panel" data-demo="ask-panel" className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
        {chat.length === 0 && (
          <div className="rounded-lg border border-dashed border-line-strong p-4 text-sm text-ink-2">
            Ask about trucks, lanes, capacity, cost, or what needs you. Answers are scripted and built from the same simulated data as the dashboards, so the numbers match. Every answer shows its work.
          </div>
        )}
        {chat.map((m) => m.from === "user"
          ? <div key={m.id} className="flex justify-end"><div data-testid="user-message" className="max-w-[85%] rounded-2xl rounded-br-sm bg-accent px-3.5 py-2 text-sm text-accent-ink">{m.text}</div></div>
          : <div key={m.id} className="space-y-3"><BrainMessage m={m} onNavigate={onNavigate} />{m.fallback && <div className="pl-9">{chips}</div>}</div>)}
        <div ref={end} />
      </div>
      <div className={cn("border-t border-line bg-panel-2 px-5 py-3", compact && "px-4")}>
        <div className="mb-2 text-[11px] font-medium text-muted">Try one of these</div>
        {chips}
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); submit(text); }}>
          <label htmlFor={compact ? "ask-input-sheet" : "ask-input"} className="sr-only">Ask the Brain</label>
          <input id={compact ? "ask-input-sheet" : "ask-input"} data-testid="ask-input" value={text} onChange={(e) => setText(e.target.value)} placeholder={`Ask as ${roleLabel(role)}`} autoComplete="off"
            className="h-10 min-w-0 flex-1 rounded-lg border border-line-strong bg-panel px-3 text-sm placeholder:text-muted" />
          <button type="submit" disabled={busy || !text.trim()} aria-label="Send" className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent text-accent-ink disabled:opacity-40"><ArrowUp aria-hidden className="h-4 w-4" /></button>
        </form>
      </div>
    </div>
  );
}
