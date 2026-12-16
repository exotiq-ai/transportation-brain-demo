"use client";

import { ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play, RadioTower, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Network } from "@/lib/fleet";
import { num, pct } from "@/lib/format";
import { config } from "@/lib/config";
import { signal, type FleetUnit, type Lens } from "@/lib/kpi/fleet";
import { loadDashboard, type Dashboard } from "@/lib/selectors";
import { useSession } from "@/lib/store/session";
import { DEMO_NOW, formatDateTime, formatTime } from "@/lib/time";
import { useData } from "@/lib/useData";
import { cn } from "@/lib/utils";
import { FleetMap } from "./FleetMap";
import { AssetReference } from "./AssetReference";

interface Scene {
  kicker: string;
  title: string;
  line: string;
  action: string;
  href: string;
  hub?: string;
  unit?: FleetUnit;
  lens?: Lens;
}

function scenes({ units, stats }: Network, d: Dashboard | undefined, ceo: boolean): Scene[] {
  const late = units
    .filter((u) => signal(u) === "late")
    .sort((a, b) => Number(!!a.manifest) - Number(!!b.manifest) || a.hoursRemaining - b.hoursRemaining)[0];
  const border =
    units.find((u) => u.currentLoadId === "L-20417") ?? units.find((u) => u.manifest?.status === "draft_ready");
  const empty = d?.deadhead.hubs.slice().sort((a, b) => b.deadhead - a.deadhead)[0];
  const gap = d?.workforce.points.filter((h) => h.weekOffset === 1).sort((a, b) => b.gapLoads - a.gapLoads)[0];
  const list: Scene[] = [
    {
      kicker: "Fleet overview",
      title: stats.moving + " tractors in motion",
      line:
        stats.loaded +
        " loaded and " +
        stats.empty +
        " empty. Dispatch flagged " +
        stats.late +
        " loads behind schedule across " +
        config.hubs.length +
        " home hubs.",
      action: "Review delayed loads",
      href: "/fleet?status=late",
    },
  ];
  if (late?.load)
    list.push({
      kicker: "Behind schedule  ·  " + late.load.id,
      title: late.load.lane,
      unit: late,
      line:
        late.load.customer +
        " · Unit #" +
        late.unit +
        " has " +
        late.hoursRemaining +
        " driver hours left at the snapshot. Check the " +
        formatDateTime(late.load.deliverAt) +
        " ET arrival estimate with dispatch.",
      action: "Inspect unit " + late.unit,
      href: "/fleet?unit=" + late.unit,
    });
  if (empty && d)
    list.push({
      kicker: "Empty miles  ·  Last 7 days",
      title: empty.hub + " at " + pct(empty.deadhead),
      line:
        num(empty.emptyMiles) +
        " miles driven without freight. Fleet deadhead is " +
        pct(d.deadhead.fleet) +
        " against a " +
        pct(config.kpis.deadhead.target) +
        " target.",
      action: "Review return loads",
      href: "/directors/operations?tab=deadhead#kpis",
      hub: empty.hubId,
      lens: "deadhead",
    });
  if (gap && gap.gapLoads > 0)
    list.push({
      kicker: "Workforce 105  ·  Next week",
      title: gap.hub + " needs " + gap.gapLoads + " slots",
      line:
        pct(gap.pct) +
        " coverage against a " +
        config.kpis.workforce105.target +
        "% target. Compare nearby capacity with expected shop returns before moving work.",
      action: "Balance capacity",
      href: "/directors/operations?tab=workforce#kpis",
      hub: gap.hubId,
      lens: "workforce",
    });
  if (border?.manifest && border.load)
    list.push({
      kicker: "Cross-border  ·  " + border.load.id,
      title: border.load.lane,
      unit: border,
      line:
        stats.border +
        " cross-border loads in transit. Unit #" +
        border.unit +
        " has a draft manifest awaiting review for " +
        border.load.customer +
        ".",
      action: ceo ? "Review manifest" : "Inspect unit " + border.unit,
      href: ceo ? "/directors/crossborder?load=" + border.load.id : "/fleet?unit=" + border.unit,
    });
  return list;
}

const control = "grid size-8 shrink-0 place-items-center rounded-md text-white hover:bg-white/15";
const duration = 12000;

/** A rotating dispatch display for a big screen. Navigation always returns to the corresponding working view. */
export function Wall({ network, close }: { network: Network; close: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [page, setPage] = useState(0);
  const [preview, setPreview] = useState(false);
  const [rotate, setRotate] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const role = useSession((s) => s.role);
  const { data } = useData("dashboard", loadDashboard);
  const stops = useMemo(() => scenes(network, data, role === "ceo"), [network, data, role]);
  const slide = stops[page] ?? stops[0];
  const step = (dir: number) => setPage((p) => (p + dir + stops.length) % stops.length);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (!rotate || preview) return;
    const handle = setTimeout(() => setPage((p) => (p + 1) % stops.length), duration);
    return () => clearTimeout(handle);
  }, [rotate, preview, page, stops.length]);
  const go = (url: string) => {
    close();
    router.push(url);
  };
  return (
    <dialog
      ref={dialog}
      aria-label="Fleet wall"
      data-testid="fleet-wall"
      onCancel={close}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
        if (e.key === "ArrowLeft") step(-1);
        if (e.key === "ArrowRight") step(1);
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-[#0c192b] p-0 text-white backdrop:bg-[#0c192b]"
    >
      <FleetMap
        units={network.units}
        wall={slide.lens ?? "dispatch"}
        hub={slide.hub}
        selected={slide.unit}
        onUnit={(u) => go("/fleet?unit=" + u.unit)}
        onHub={(id) => go("/fleet?hub=" + id)}
      />
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center gap-4 bg-gradient-to-b from-[#081422] via-[#081422bb] to-transparent px-5 pt-4 pb-12 sm:px-7">
        <div className="mr-auto flex items-center gap-3">
          <RadioTower className="size-6 text-sky-300" />
          <div>
            <h2 className="text-base font-semibold tracking-tight">Fleet wall</h2>
            <div className="text-[11px] text-slate-300">Simulation · {formatTime(DEMO_NOW)} ET snapshot</div>
          </div>
        </div>
        <div className="hidden items-center gap-6 pr-4 md:flex">
          {[
            [network.stats.total, "Units"],
            [network.stats.late, "Behind schedule"],
            [network.stats.shop, "In shop"],
            [network.stats.border, "Cross-border"],
          ].map(([n, title]) => (
            <div key={title} className="flex items-baseline gap-2">
              <span className="text-xl font-semibold">{n}</span>
              <span className="text-xs text-slate-300">{title}</span>
            </div>
          ))}
        </div>
        <button
          className={cn(control, "pointer-events-auto border border-white/20 bg-black/30")}
          aria-label="Close fleet wall"
          onClick={close}
        >
          <X size={17} />
        </button>
      </div>
      <section className="absolute bottom-[112px] left-4 w-[min(350px,calc(100%-32px))] overflow-hidden rounded-2xl border border-white/15 bg-[#091828eb] text-white shadow-xl backdrop-blur-md md:bottom-[122px] md:left-7 md:w-[360px]">
        <div className="flex items-center gap-1 px-4 pt-3 text-xs font-medium text-slate-300">
          <span className="mr-auto tracking-wide">
            Dispatch briefing · {page + 1} / {stops.length}
          </span>
          <button className={control} aria-label="Previous story" onClick={() => step(-1)}>
            <ChevronLeft size={17} />
          </button>
          <button
            className={control}
            aria-label={rotate ? "Pause stories" : "Rotate stories"}
            onClick={() => setRotate((r) => !r)}
          >
            {rotate ? <Pause className="size-3.5 fill-current" /> : <Play className="size-3.5 fill-current" />}
          </button>
          <button className={control} aria-label="Next story" onClick={() => step(1)}>
            <ChevronRight size={17} />
          </button>
        </div>
        <div key={slide.title} className="reveal px-5 pt-2 pb-5">
          {slide.unit && <AssetReference unit={slide.unit} view="wall" onPreview={setPreview} />}
          <div className="text-xs font-medium text-sky-300">{slide.kicker}</div>
          <h3 className="mt-1 text-[22px] leading-tight font-semibold tracking-tight">{slide.title}</h3>
          <p className="mt-2 text-[13px] leading-relaxed text-slate-300">{slide.line}</p>
          <button
            onClick={() => go(slide.href)}
            className="mt-3 flex items-center gap-1.5 text-xs font-semibold hover:underline"
          >
            {slide.action}
            <ArrowUpRight size={14} />
          </button>
        </div>
        <div className="h-0.5 w-full bg-white/10">
          {rotate && !preview && (
            <div
              key={page}
              className="h-full origin-left bg-sky-300"
              style={{ animation: "wall-step " + duration + "ms linear" }}
            />
          )}
        </div>
      </section>
    </dialog>
  );
}
