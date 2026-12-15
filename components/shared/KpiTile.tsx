"use client";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import Link from "next/link";
import type { KpiTileData } from "@/lib/selectors";
import { cn } from "@/lib/utils";

export function KpiTile({ tile }: { tile: KpiTileData }) {
  const flat = tile.delta.startsWith("Flat") || /^[+-]?\$?0\.0+\b/.test(tile.delta);
  const Arrow = flat ? Minus : tile.delta.startsWith("-") ? ArrowDownRight : ArrowUpRight;
  const good = tile.status === "on_target";
  const tint = good ? "var(--good)" : tile.status === "off_target" ? "var(--bad)" : "var(--accent)";
  const lo = Math.min(...tile.series),
    range = Math.max(...tile.series) - lo || 1;
  const points = tile.series.map((n, i) => [2 + (i * 78) / (tile.series.length - 1), 29 - (24 * (n - lo)) / range]);
  const d = "M" + points.map(([x, y]) => [x, y].join(",")).join(" L");
  const id = "chart-" + tile.id;
  return (
    <Link
      href={tile.href}
      title={tile.sub}
      data-testid={`kpi-${tile.id}`}
      className="kpi-entry group block border-line bg-panel transition hover:border-accent/60 md:rounded-xl md:border md:p-3 xl:p-4"
    >
      <div className="kpi-label flex items-center justify-between gap-1 text-xs font-medium text-ink-2 xl:text-[13px]">
        {tile.label}
        <span
          className={cn(
            "ml-auto size-2 shrink-0 rounded-full",
            good ? "bg-teal-500" : tile.status === "watch" ? "bg-amber-500" : "bg-rose-500",
          )}
          title={good ? "On target" : tile.status === "watch" ? "Watch" : "Off target"}
        />
      </div>
      <div className="kpi-metric my-2.5 flex items-end justify-between gap-1">
        <div
          className="text-[24px] leading-none font-semibold tracking-[-.05em] text-ink xl:text-[29px]"
          data-testid={`kpi-${tile.id}-value`}
        >
          {tile.display}
        </div>
        <svg viewBox="0 0 84 36" className="w-[41%] max-w-[95px]" role="img" aria-label="8 week trend">
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop stopColor={tint} stopOpacity=".23" />
              <stop offset="1" stopColor={tint} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={d + " L80,36 L2,36 Z"} fill={`url(#${id})`} />
          <path
            className="trend-line"
            pathLength="1"
            d={d}
            fill="none"
            stroke={tint}
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <circle cx="80" cy={points.at(-1)?.[1]} r="3" fill={tint} stroke="var(--panel)" strokeWidth="1" />
        </svg>
      </div>
      <div className="kpi-target flex items-center gap-1 text-[11px] text-muted">
        <span className={cn("font-medium", good ? "text-good" : tile.status === "watch" ? "text-warn" : "text-bad")}>
          {tile.target}
        </span>
        <span className="hidden text-muted 2xl:inline">· {tile.period}</span>
      </div>
      <div className="kpi-delta mt-1 flex items-center gap-1 text-[10px] text-muted xl:text-[11px]">
        <Arrow className={cn("size-3.5 shrink-0", flat ? "text-muted" : tile.deltaGood ? "text-good" : "text-bad")} />
        {flat ? (tile.delta.includes("this week") ? "Flat vs. this week" : "Flat vs. last week") : tile.delta}
      </div>
    </Link>
  );
}
