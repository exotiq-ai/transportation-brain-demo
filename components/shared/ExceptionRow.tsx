"use client";
import { Search } from "lucide-react";
import { SeverityBadge, SystemChip } from "@/components/shared/bits";
import { Button } from "@/components/ui";
import { actorName, directorBySlug } from "@/lib/config";
import { t } from "@/lib/i18n/en";
import { useSession } from "@/lib/store/session";
import type { Exception } from "@/lib/types";

export function ExceptionRow({ e, showDirector = true }: { e: Exception; showDirector?: boolean }) {
  const openTrace = useSession((s) => s.openTrace);
  return (
    <li data-testid={`exception-${e.id}`} data-demo={e.rank === 1 ? "exception-top" : undefined} className="grid grid-cols-[84px_1fr_auto] items-start gap-3 px-4 py-3">
      <SeverityBadge severity={e.severity} />
      <div className="min-w-0">
        <div className="text-sm font-semibold text-ink">{e.title}</div>
        <p className="mt-0.5 text-[13px] text-ink-2">{e.summary}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
          {showDirector && <span className="font-medium text-ink-2">{directorBySlug(e.directorSlug)?.name}</span>}
          <span>{showDirector ? "· " : ""}{actorName(e.agentId)}</span>
          {e.systems.map((s) => <SystemChip key={s} id={s} />)}
        </div>
      </div>
      <Button size="sm" onClick={() => openTrace(e.traceId)} aria-label={`Explain: ${e.title}`}><Search aria-hidden className="h-3.5 w-3.5" />{t.actions.explain}</Button>
    </li>
  );
}
