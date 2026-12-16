"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, FileSearch, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { Button, Card, Skeleton } from "@/components/ui";
import { SystemChip } from "@/components/shared/bits";
import { actorName } from "@/lib/config";
import { t } from "@/lib/i18n/en";
import { visibleTo } from "@/lib/permissions";
import { assign, owners, toggleComplete, useReview } from "@/lib/store/review";
import { useSession } from "@/lib/store/session";
import { dayToDateStr } from "@/lib/time";
import type { MissingDataRequest } from "@/lib/types";

function Request({ item }: { item: MissingDataRequest }) {
  const openTrace = useSession((s) => s.openTrace);
  const assignment = useReview((s) => s.assignments[item.id]);
  const people = owners[item.directorSlug] ?? [];
  const [edit, setEdit] = useState(false);
  const [owner, setOwner] = useState(assignment?.owner ?? people[0]);
  const [due, setDue] = useState(assignment?.due ?? dayToDateStr(7));
  return (
    <li className="py-5 first:pt-1 last:pb-1">
      <div className="flex items-center justify-between gap-2 text-xs font-medium">
        <span className="text-muted">{actorName(item.agentId)}</span>
        <span className={assignment?.done ? "text-good" : assignment ? "text-accent" : "text-warn"}>
          {assignment?.done ? "Follow-up complete" : assignment ? "Assigned" : "Unassigned"}
        </span>
      </div>
      <h3 className="mt-2 text-[15px] leading-snug font-semibold tracking-tight">{item.text}</h3>
      <p className="mt-1.5 text-sm text-ink-2">{item.ask}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {item.systems.map((id) => (
          <SystemChip key={id} id={id} />
        ))}
        <button
          type="button"
          onClick={() => openTrace(item.traceId)}
          className="inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-accent"
        >
          <FileSearch size={14} />
          Source records
        </button>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {assignment && (
            <span className="text-xs text-muted">
              {assignment.owner} · {assignment.due}
            </span>
          )}
          {!assignment?.done && (
            <Button size="sm" onClick={() => setEdit(!edit)} aria-expanded={edit}>
              {edit ? "Cancel" : assignment ? "Edit" : "Assign follow-up"}
            </Button>
          )}
          {assignment && !edit && (
            <Button size="sm" onClick={() => toggleComplete(item.id)}>
              {assignment.done ? "Reopen" : "Complete"}
            </Button>
          )}
        </div>
      </div>
      {edit && (
        <form
          className="mt-3 flex flex-wrap items-end gap-3 rounded-lg bg-panel-2 p-3 text-xs font-medium"
          onSubmit={(e) => {
            e.preventDefault();
            if (!assign(item.id, owner, due)) {
              toast.error("Choose a valid owner and date.");
              return;
            }
            setEdit(false);
            toast.success("Saved to Weekly review in this session.");
          }}
        >
          <label className="flex min-w-0 grow flex-col gap-1">
            Owner
            <select
              className="h-10 rounded-lg border border-line bg-panel px-3 text-base sm:text-sm"
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
            >
              {people.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <label className="flex min-w-0 grow flex-col gap-1">
            Due date
            <input
              className="h-10 min-w-0 rounded-lg border border-line bg-panel px-3 text-base sm:text-sm"
              required
              type="date"
              value={due}
              min={dayToDateStr(0)}
              onChange={(e) => setDue(e.target.value)}
            />
          </label>
          <Button variant="primary" type="submit" className="h-10">
            Save follow-up
          </Button>
        </form>
      )}
    </li>
  );
}

export function DataMaintenance() {
  const role = useSession((s) => s.role);
  const brain = useSession((s) => s.brain);
  const missing = visibleTo(role, brain.missing);
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-5 sm:px-7">
      <h1 className="text-[26px] font-semibold tracking-[-.045em]">Settings</h1>
      <div className="my-5 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <Settings2 size={19} /> Data maintenance
        </h2>
        <Link href="/review#requests" className="flex items-center gap-1.5 text-sm font-medium text-accent">
          Weekly review
          <ArrowRight size={15} />
        </Link>
      </div>
      <Card className="p-4 sm:px-6 sm:py-5">
        <h3 className="text-lg font-semibold tracking-tight">{t.brief.missing}</h3>
        <p className="mt-1 mb-5 text-[13px] text-muted">
          Assign data gaps to the team. Closing a follow-up keeps the source limitation visible until a new check
          verifies access.
        </p>
        {brain.ready ? (
          <ul className="divide-y divide-line" data-testid="missing-data" data-demo="missing-data">
            {missing.map((m) => (
              <Request item={m} key={role + m.id} />
            ))}
          </ul>
        ) : (
          <Skeleton className="h-52" />
        )}
      </Card>
    </div>
  );
}
