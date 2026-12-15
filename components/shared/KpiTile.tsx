"use client";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import Link from "next/link";
import { Sparkline, StatusBadge, statusColorVar } from "@/components/shared/bits";
import type { KpiTileData } from "@/lib/selectors";
import { cn } from "@/lib/utils";

export function KpiTile({ tile }: { tile: KpiTileData }) {
  const flat = /^[+-]?\$?0\.0+\b/.test(tile.delta);
  const Arrow = flat ? Minus : tile.delta.startsWith("-") ? ArrowDownRight : ArrowUpRight;
  return (
    <Link href={tile.href} data-testid={`kpi-${tile.id}`} className="group block rounded-xl border border-line bg-panel p-3.5 transition-colors hover:border-accent">
      <div className="flex items-start justify-between gap-2">
        <div className="text-[13px] font-medium text-ink-2">{tile.label}</div>
        <StatusBadge status={tile.status} />
      </div>
      <div className="mt-1.5 flex items-end justify-between gap-2">
        <div>
          <div data-testid={`kpi-${tile.id}-value`} className="text-[28px] leading-none font-semibold tracking-tight text-ink">{tile.display}</div>
          <div className="mt-1.5 text-xs font-medium whitespace-nowrap text-ink-2">{tile.target}</div>
        </div>
        <Sparkline values={tile.series} color={statusColorVar(tile.status)} width={84} />
      </div>
      <div className="mt-2.5 flex items-center gap-1 border-t border-line pt-2 text-[11px] text-muted">
        <Arrow aria-hidden className={cn("h-3.5 w-3.5", flat || tile.deltaGood === null ? "text-muted" : tile.deltaGood ? "text-good" : "text-bad")} />
        <span>{tile.delta}</span>
      </div>
      <div className="mt-0.5 text-[11px] text-muted">{tile.period}{tile.sub ? <span className="text-ink-2"> · {tile.sub}</span> : null}</div>
    </Link>
  );
}
