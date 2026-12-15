"use client";
import {
  ArrowUp,
  ArrowUpRight,
  ChartNoAxesCombined,
  ChevronDown,
  CircleDollarSign,
  ClipboardCheck,
  ListFilter,
  Loader2,
  Truck,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AnswerTableView, DeniedCard, LinksRow, RichText, SimTag, SystemChip } from "@/components/shared/bits";
import { useCompact } from "@/components/shared/useCompact";
import { askBrain } from "@/lib/actions";
import { intents } from "@/lib/agents/intents";
import { t } from "@/lib/i18n/en";
import type { Role } from "@/lib/tools/types";
import { roleLabel } from "@/lib/permissions";
import { useAuditStore } from "@/lib/store/audit";
import { useSession, type ChatMessage } from "@/lib/store/session";
import { cn } from "@/lib/utils";

function BrainMessage({ m, onNavigate }: { m: ChatMessage; onNavigate?: () => void }) {
  const trace = useAuditStore((s) => (m.traceId ? s.traces[m.traceId] : undefined));
  const openTrace = useSession((s) => s.openTrace);
  const done = m.status === "done";
  const phone = useCompact();
  return (
    <div data-testid="brain-message" data-status={m.status} className="reveal flex gap-2.5">
      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="text-xs text-muted">{roleLabel(m.role)} view</div>
        {m.chips && m.chips.length > 0 && !(phone && done) && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Systems called">
            {m.chips.map((c, i) => (
              <li
                key={i}
                className="reveal inline-flex max-w-full flex-wrap items-center gap-1 rounded-md border border-line bg-panel px-1 py-0.5"
              >
                <SystemChip id={c.system} className="border-0 bg-transparent px-0.5" />
                <code className="font-mono text-[10px] text-muted">{c.toolId.split(".")[1]}</code>
                {!c.status ? (
                  <Loader2 aria-label="running" className="h-3 w-3 animate-spin text-accent" />
                ) : (
                  <span
                    className={cn(
                      "rounded px-1 text-[10px] font-semibold",
                      c.status === "ok"
                        ? "text-good"
                        : c.status === "denied"
                          ? "text-ink"
                          : c.status === "queued_for_approval"
                            ? "text-accent"
                            : "text-warn",
                    )}
                  >
                    {c.status === "ok" ? "ok" : c.status === "queued_for_approval" ? "held" : c.status}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {m.status === "thinking" && !m.chips?.length && (
          <div className="flex items-center gap-2 text-sm text-muted">
            <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" />
            Thinking
          </div>
        )}
        {m.text && <RichText text={m.text} />}
        {done && trace?.denied && <DeniedCard denied={trace.denied} />}
        {done && trace?.table && <AnswerTableView table={trace.table} />}
        {done && trace?.links && <LinksRow links={trace.links} onNavigate={onNavigate} />}
        {done && m.traceId && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="show-work"
              onClick={() => openTrace(m.traceId!)}
              className="text-xs font-semibold text-accent underline-offset-2 hover:underline max-md:min-h-11 max-md:text-sm"
            >
              {t.actions.showWork}
              {phone && !!m.chips?.length && (
                <span>
                  {" "}
                  · {m.chips.length} {m.chips.length === 1 ? "call" : "calls"}
                </span>
              )}
            </button>
            <SimTag />
          </div>
        )}
      </div>
    </div>
  );
}

const groups = [
  { name: "Dispatch", Icon: Truck, ids: ["truck", "late", "shop", "border"] },
  { name: "Performance", Icon: ChartNoAxesCombined, ids: ["deadhead", "workforce", "underpriced", "lift"] },
  { name: "Operating costs", Icon: CircleDollarSign, ids: ["cost", "spend", "fuel", "payroll"] },
  { name: "Decisions & systems", Icon: ClipboardCheck, ids: ["needs", "upgrades", "manifest"] },
];
const examples = new Map(intents.map((i) => [i.id, i.example]));

// Keep the payroll question accessible to demonstrate the gateway's role check.
// Omit CEO-only proposals and department models from VP shortcuts.
function Questions({
  role,
  busy,
  compact,
  submit,
}: {
  role: Role;
  busy: boolean;
  compact?: boolean;
  submit: (q: string) => void;
}) {
  const phone = useCompact();
  const [openGroup, setOpenGroup] = useState("Dispatch");
  return (
    <div
      className={cn(
        "reveal grid gap-4 max-md:gap-0 max-md:divide-y max-md:divide-line max-md:rounded-xl max-md:border max-md:border-line max-md:bg-panel",
        !compact && "md:grid-cols-2",
      )}
      data-testid="suggestions"
    >
      {groups.map(({ name, Icon, ids }) => (
        <section key={name} className="min-w-0">
          <h3 className="font-semibold text-ink">
            {phone ? (
              <button
                type="button"
                aria-expanded={name === openGroup}
                onClick={() => setOpenGroup(name === openGroup ? "" : name)}
                className="flex items-center gap-2 w-full text-[15px] min-h-12 px-3"
              >
                <Icon aria-hidden className="size-[18px] text-ink-2" />
                {name}
                <ChevronDown
                  aria-hidden
                  className={cn("ml-auto size-4 text-muted transition-transform", openGroup === name && "rotate-180")}
                />
              </button>
            ) : (
              <span className="mb-2 flex items-center gap-2 text-[13px]">
                <Icon aria-hidden className="size-4 text-muted" />
                {name}
              </span>
            )}
          </h3>
          <div
            hidden={phone && name !== openGroup}
            className="divide-y divide-line overflow-hidden md:rounded-xl md:border border-line md:bg-panel max-md:ml-3"
          >
            {ids
              .filter((id) => role === "ceo" || !["lift", "spend", "manifest"].includes(id))
              .map((id) => (
                <button
                  key={id}
                  type="button"
                  disabled={busy}
                  onClick={() => submit(examples.get(id)!)}
                  className="group flex w-full max-md:min-h-11 max-md:text-sm max-md:pl-0 items-center justify-between gap-2 px-3 py-2.5 text-left text-[13px] leading-snug text-ink-2 transition-colors hover:bg-accent-soft hover:text-accent focus-visible:-outline-offset-2 disabled:opacity-50"
                >
                  {examples.get(id)}
                  <ArrowUpRight
                    aria-hidden
                    className="size-3.5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent"
                  />
                </button>
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}

interface PanelProps {
  onNavigate?: () => void;
  compact?: boolean;
}

export function AskPanel(props: PanelProps) {
  const role = useSession((s) => s.role);
  const epoch = useSession((s) => s.epoch);
  return <Conversation key={`${role}-${epoch}`} role={role} {...props} />;
}

function Conversation({ role, onNavigate, compact }: PanelProps & { role: Role }) {
  const history = useSession((s) => s.chat);
  const [text, setText] = useState("");
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const chat = history.filter((m) => m.role === role);
  const busy = history.some((m) => m.from === "brain" && m.status !== "done");
  const first = !chat.length;
  const phone = useCompact();
  const visible = expanded ?? !!chat[chat.length - 1]?.fallback;
  useEffect(() => {
    const container = scroll.current;
    if (!container || first) return;
    const answer = container.querySelector<HTMLElement>("[data-testid=brain-message]:last-child");
    // Keep the start of long answers in view, including the six-lane comparison.
    if (phone && answer && answer.dataset.status === "done" && answer.offsetHeight > container.clientHeight) {
      container.scrollTop += answer.getBoundingClientRect().top - container.getBoundingClientRect().top - 12;
    } else container.scrollTop = container.scrollHeight;
  }, [history, first, visible, phone]);
  const submit = (q: string) => {
    if (busy || !q.trim()) return;
    setExpanded(null);
    setText("");
    if (phone) input.current?.blur();
    else input.current?.focus({ preventScroll: true });
    void askBrain(q);
  };
  const questions = <Questions role={role} busy={busy} compact={compact} submit={submit} />;
  return (
    <div data-testid="ask-panel" data-demo="ask-panel" className="flex h-full min-h-0 flex-col">
      <div
        ref={scroll}
        className={cn(
          "min-h-0 flex-1 overflow-y-auto p-4",
          !compact && "sm:p-6",
          first && "flex flex-col justify-start",
        )}
      >
        {first ? (
          <div className="md:my-auto">
            <div className="mb-3 md:mb-5 flex flex-wrap items-center gap-2">
              <h2 className="text-sm text-muted md:text-lg md:text-ink font-semibold tracking-tight">
                Quick questions
              </h2>
              <span className="ml-auto rounded-md text-xs text-muted">{roleLabel(role)} view</span>
            </div>
            {questions}
            <p className="mt-5 text-xs text-muted">
              To find a truck, try “Where is unit 4417?” with any four-digit unit number.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {chat.map((m) =>
              m.from === "user" ? (
                <div key={m.id} className="reveal flex justify-end">
                  <div
                    data-testid="user-message"
                    className="max-w-[85%] rounded-2xl rounded-br-sm bg-accent px-3.5 py-2 text-sm wrap-anywhere text-accent-ink"
                  >
                    {m.text}
                  </div>
                </div>
              ) : (
                <BrainMessage key={m.id} m={m} onNavigate={onNavigate} />
              ),
            )}
          </div>
        )}
      </div>
      <div
        className={cn(
          "shrink-0 border-t border-line bg-panel-2 p-3 md:px-5 md:py-4 max-md:bg-panel",
          compact && "sm:p-4",
          !first && "max-md:pt-0",
        )}
      >
        {!first && (
          <>
            <button
              type="button"
              aria-expanded={visible}
              onClick={() => setExpanded(!visible)}
              className="md:mb-2.5 max-md:min-h-11 max-md:text-sm flex items-center gap-1.5 text-xs font-medium text-ink-2 hover:text-accent"
            >
              <ListFilter aria-hidden className="size-3.5" />
              Quick questions
              <ChevronDown aria-hidden className={cn("size-3.5 transition-transform", visible && "rotate-180")} />
            </button>
            {visible && <div className="mb-3 max-h-[min(38dvh,340px)] overflow-y-auto pr-1">{questions}</div>}
          </>
        )}
        <form
          className="flex items-center gap-2 rounded-xl border border-line-strong bg-panel p-1.5 shadow-sm focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/15"
          onSubmit={(e) => {
            e.preventDefault();
            submit(text);
          }}
        >
          <label htmlFor={compact ? "ask-input-sheet" : "ask-input"} className="sr-only">
            Ask the Brain
          </label>
          <input
            ref={input}
            id={compact ? "ask-input-sheet" : "ask-input"}
            data-testid="ask-input"
            enterKeyHint="send"
            autoFocus={compact && !phone}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={busy ? "Checking source systems…" : `Ask as ${roleLabel(role)}…`}
            autoComplete="off"
            className="h-9 min-w-0 flex-1 px-2 text-sm placeholder:text-muted focus-visible:outline-none!"
          />
          <button
            type="submit"
            disabled={busy || !text.trim()}
            aria-label="Send"
            className="flex size-9 max-md:size-11 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-ink transition-colors disabled:bg-panel-2 disabled:text-muted"
          >
            {busy ? (
              <Loader2 aria-hidden className="size-4 animate-spin" />
            ) : (
              <ArrowUp aria-hidden className="size-4" />
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
