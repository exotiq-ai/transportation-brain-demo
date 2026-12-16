"use client";
import {
  Crosshair,
  Layers3,
  LocateFixed,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Sheet } from "@/components/ui";
import { useCompact } from "@/components/shared/useCompact";
import { config } from "@/lib/config";
import { basePoints } from "@/lib/geo/routes";
import { position, signal, statusNames, type FleetUnit, type Lens } from "@/lib/kpi/fleet";
import { DEMO_NOW, formatTime } from "@/lib/time";
import { loadDashboard } from "@/lib/selectors";
import { useData } from "@/lib/useData";
import { legend, lenses, mapReadings } from "./lenses";
import { cn } from "@/lib/utils";
import { AssetReference } from "./AssetReference";
import {
  colors,
  drawBase,
  drawTraffic,
  getGround,
  initialLayers,
  type Camera,
  type Ground,
  type Hit,
  type Layers,
} from "./cartography";

type Props = {
  units: FleetUnit[];
  compact?: boolean;
  onExpand?: () => void;
  expanded?: boolean;
  wall?: Lens;
  suspended?: boolean;
  selected?: FleetUnit;
  hub?: string;
  crossBorder?: boolean;
  onUnit: (u: FleetUnit) => void;
  onHub: (id: string) => void;
  onGateway?: (id: string) => void;
  onTime?: (minutes: number) => void;
};
const layerNames = {
  units: "Tractor positions",
  hubs: "Planning hubs",
  gateways: "Border gateways",
  routes: "Freight corridors",
  roads: "Highways",
  labels: "Place names",
};
const priority = (v: FleetUnit) => (signal(v) === "late" ? 0 : v.status === "empty" ? 1 : 2);
const mapButton =
  "grid size-8 place-items-center rounded-md border border-white/15 bg-[#142335]/95 text-white shadow-md hover:bg-[#2b4361]";
const icon = "size-4";
const limit = (n: number, from: number, to: number) => Math.max(from, Math.min(to, n));
type Command = "zoom" | "wide" | "follow" | "fit" | "home";
const clock = (minutes: number) => formatTime(DEMO_NOW.getTime() + Math.round(minutes) * 60000);

export function FleetMap({
  units,
  compact,
  onExpand,
  expanded,
  wall,
  suspended,
  selected,
  hub,
  crossBorder,
  onUnit,
  onHub,
  onGateway,
  onTime,
}: Props) {
  const handheld = useCompact("(max-width: 1023px)");
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const [layers, setLayers] = useState(initialLayers);
  const [lens, setLens] = useState<Lens>("dispatch");
  const { data } = useData("dashboard", loadDashboard);
  const readings = useMemo(() => mapReadings(lens, data), [lens, data]);
  const [popover, setPopover] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(120);
  const [now, setNow] = useState(0);
  const time = useRef(0);
  useEffect(() => {
    onTime?.(now);
  }, [now, onTime]);
  const [following, setFollowing] = useState(false);
  const [hover, setHover] = useState<Hit>();
  const [wide, setWide] = useState(false);
  const command = useRef<(cmd: Command, n?: number) => void>(() => {});
  const sorted = useMemo(() => [...units].sort((a, b) => priority(a) - priority(b)), [units]);
  const routes = useMemo(() => new Set(sorted.flatMap((u) => (u.route ? [u.route] : []))), [sorted]);
  const isWall = !!wall;
  const settings = useRef({
    sorted,
    routes,
    selected,
    hub,
    crossBorder,
    suspended,
    expanded,
    layers,
    readings,
    playing,
    speed,
    onUnit,
    onHub,
    onGateway,
  });
  useEffect(() => {
    settings.current = {
      sorted,
      routes,
      selected,
      hub,
      crossBorder,
      suspended,
      expanded,
      layers,
      readings,
      playing,
      speed,
      onUnit,
      onHub,
      onGateway,
    };
  });
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false);
  }, []);
  useEffect(() => {
    const top = front.current!,
      base = back.current!;
    const c = top.getContext("2d")!,
      b = base.getContext("2d")!;
    let w = 0,
      h = 0,
      map: Ground | null = null,
      frame = 0,
      stop = false,
      visible = true,
      follow = false;
    let cam: Camera = { x: 0, y: 0, scale: 0 },
      target = cam;
    let last = 0,
      nextUpdate = 0,
      dirty = true,
      hits: Hit[] = [];
    let old = settings.current;
    const regional = () => ({
      x: -200,
      y: compact ? 160 : isWall ? 340 : w < 600 ? 920 : 750,
      scale: Math.min((w - 60) / 10800, (h - (compact ? (w < 600 ? 72 : 80) : isWall ? 214 : 140)) / 9650),
    });
    const fit = (mode: Command) => {
      const { selected, hub, expanded } = settings.current;
      if (mode === "wide") {
        const scale = Math.max(
          0.005,
          Math.min((w - (w < 500 ? 68 : 127)) / 36500, (h - (compact ? 88 : isWall ? 215 : 172)) / 19700),
        );
        return { x: -14100, y: 4780 + (compact ? 0 : isWall ? 9 : 24) / scale, scale };
      }
      if (mode === "fit" && selected?.route) {
        const xs = selected.route.points.map((p) => p[0]),
          ys = selected.route.points.map((p) => p[1]);
        const dx = Math.max(...xs) - Math.min(...xs),
          dy = Math.max(...ys) - Math.min(...ys);
        // Leave the route, unit marker and endpoint labels clear of the
        // reference photo, including the tall phone and landscape layouts.
        const side = expanded && w >= 540;
        const gutter = isWall ? Math.min(325, w * 0.27) : side ? Math.min(w * 0.45, 318) : 0;
        const topPad = isWall ? 111 : expanded && !side ? Math.min(222, h * 0.45) : 64;
        const bottomPad = isWall ? 129 : expanded && h <= 440 ? 80 : 116;
        const scale = Math.max(0.005, Math.min(0.25, (w - 145 - gutter) / dx, (h - topPad - bottomPad) / dy));
        return {
          x: Math.min(...xs) + dx / 2 - gutter / (2 * scale),
          y: Math.min(...ys) + dy / 2 + (bottomPad - topPad) / (2 * scale),
          scale,
        };
      }
      if (mode !== "home" && (selected || hub)) {
        const [x, y] = selected ? position(selected, time.current).point : basePoints.get(hub!)!;
        return { x, y, scale: mode === "follow" ? 0.28 : isWall ? 0.105 : 0.135 };
      }
      return regional();
    };
    const constrain = (camera: Camera) => ({
      x: limit(camera.x, -36700, 7400),
      y: limit(camera.y, -7000, 15400),
      scale: limit(camera.scale, 0.005, 0.68),
    });
    const tracking = (on: boolean) => {
      follow = on;
      setFollowing(on);
    };
    const zoom = (n: number, px = w / 2, py = h / 2) => {
      const s = limit(target.scale * n, 0.005, 0.68);
      target = constrain({
        x: cam.x + (px - w / 2) * (1 / cam.scale - 1 / s),
        y: cam.y + (py - h / 2) * (1 / cam.scale - 1 / s),
        scale: s,
      });
    };
    command.current = (cmd, n) => {
      tracking(cmd === "follow");
      setWide(cmd === "wide");
      setHover(undefined);
      if (cmd === "zoom") zoom(n || 1);
      else target = constrain(fit(cmd));
    };
    const size = new ResizeObserver(([entry]) => {
      ({ width: w, height: h } = entry.contentRect);
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      for (const el of [base, top]) {
        el.width = Math.round(w * ratio);
        el.height = Math.round(h * ratio);
        el.getContext("2d")!.setTransform(ratio, 0, 0, ratio, 0, 0);
      }
      const { selected, hub, readings } = settings.current;
      // Entering full screen or rotating the device keeps an active follow.
      target = constrain(fit(follow && selected ? "follow" : selected || hub ? "fit" : readings.size ? "home" : "wide"));
      if (!cam.scale)
        cam = reduced
          ? target
          : constrain({
              x: target.x - 440,
              y: target.y + 315,
              scale: target.scale * (compact ? 0.84 : 0.69),
            });
      dirty = true;
    });
    size.observe(top);
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    intersection.observe(top);
    getGround()
      .then((data) => {
        map = data;
        dirty = true;
      })
      .catch(() => {
        if (!stop) setFailed(true);
      });
    let pulseTime = 0,
      paintedAt = -Infinity;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tick = (stamp: number) => {
      frame = requestAnimationFrame(tick);
      if (!visible || settings.current.suspended || !cam.scale || stamp - last < 30) return;
      const elapsed = Math.min(75, stamp - last);
      last = stamp;
      const opts = settings.current;
      const { sorted, selected, layers, routes, playing, speed } = opts;
      if (playing) {
        time.current += (elapsed * speed) / 60000;
        if (time.current >= 180) {
          if (compact || isWall) time.current = 0;
          else {
            time.current = 180;
            setPlaying(false);
          }
        }
        if (stamp > nextUpdate) {
          setNow(Math.round(time.current));
          nextUpdate = stamp + 250;
        }
      }
      if (follow && selected && (playing || paintedAt !== time.current)) {
        const [x, y] = position(selected, time.current).point;
        target = { x, y, scale: target.scale };
      }
      if (old.layers !== layers || old.routes !== routes || old.selected !== selected) dirty = true;
      if (!playing && !dirty && old.readings === opts.readings && target === cam && paintedAt === time.current) return;
      old = opts;
      if (target !== cam) {
        const mix = reduced ? 1 : 1 - Math.exp(-elapsed / (isWall ? 360 : 140));
        const lerp = (a: number, b: number) => a + (b - a) * mix;
        cam = { x: lerp(cam.x, target.x), y: lerp(cam.y, target.y), scale: lerp(cam.scale, target.scale) };
        if (
          Math.abs(target.scale - cam.scale) < 0.00002 &&
          Math.hypot(cam.x - target.x, cam.y - target.y) * cam.scale < 0.3
        )
          cam = target;
        dirty = true;
      }
      if (dirty) {
        drawBase(b, map, cam, w, h, layers, routes, selected);
        dirty = false;
      }
      if (playing) pulseTime += elapsed;
      paintedAt = time.current;
      hits = drawTraffic(c, cam, w, h, layers, sorted, time.current, reduced ? 0 : pulseTime, opts.readings, selected);
    };
    frame = requestAnimationFrame(tick);
    const wheel = (e: WheelEvent) => {
      if (compact && !e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      tracking(false);
      zoom(Math.exp(-limit(e.deltaY, -120, 120) * 0.0035), e.offsetX, e.offsetY);
      setHover(undefined);
    };
    let start: { x: number; y: number; cam: Camera } | undefined;
    const pick = (e: PointerEvent) => {
      let hit: Hit | undefined,
        dist = e.pointerType === "touch" ? 21 : 12;
      for (const item of hits) {
        const box = item.box;
        if (
          box &&
          e.offsetX >= box.left &&
          e.offsetX <= box.left + box.width &&
          e.offsetY >= box.top &&
          e.offsetY <= box.top + box.height
        )
          return item;
        const d = Math.hypot(item.x - e.offsetX, item.y - e.offsetY);
        if (d <= dist) {
          hit = item;
          dist = d;
        }
      }
      return hit;
    };
    // Track a two-finger gesture in world coordinates so the road beneath
    // the midpoint stays pinned while the user pinches and pans.
    const pointers = new Map<number, [number, number]>();
    let pinch: { d: number; x: number; y: number; scale: number } | undefined;
    const pair = () => {
      const [a, b] = Array.from(pointers.values());
      return {
        x: (a[0] + b[0]) / 2 - w / 2,
        y: (a[1] + b[1]) / 2 - h / 2,
        d: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])),
      };
    };
    const down = (e: PointerEvent) => {
      if (!cam.scale) return;
      top.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
      if (pointers.size >= 2) {
        start = undefined;
        const { x, y, d } = pair();
        pinch = { d, x: cam.x + x / cam.scale, y: cam.y + y / cam.scale, scale: cam.scale };
        tracking(false);
        setHover(undefined);
        return;
      }
      start = { x: e.offsetX, y: e.offsetY, cam };
      setHover(undefined);
    };
    const move = (e: PointerEvent) => {
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
      if (pinch && pointers.size >= 2) {
        const { x, y, d } = pair();
        const scale = limit((pinch.scale * d) / pinch.d, 0.005, 0.68);
        cam = target = constrain({ x: pinch.x - x / scale, y: pinch.y - y / scale, scale });
        dirty = true;
        return;
      }
      if (e.pointerType === "touch" && !start) return;
      if (start) {
        const dx = e.offsetX - start.x,
          dy = e.offsetY - start.y;
        if (Math.hypot(dx, dy) > 3) {
          tracking(false);
          cam = target = constrain({ ...start.cam, x: start.cam.x - dx / cam.scale, y: start.cam.y - dy / cam.scale });
          dirty = true;
        }
        return;
      }
      const item = pick(e);
      top.style.cursor = item ? "pointer" : "grab";
      setHover(item);
    };
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = undefined;
      if (start && Math.hypot(e.offsetX - start.x, e.offsetY - start.y) < 5) {
        const item = pick(e);
        if (item?.unit) settings.current.onUnit(item.unit);
        if (item?.hub) settings.current.onHub(item.hub);
        if (item?.gateway) settings.current.onGateway?.(item.gateway);
      }
      start = undefined;
      setHover(undefined);
    };
    top.addEventListener("wheel", wheel, { passive: false });
    top.onpointerdown = down;
    top.onpointermove = move;
    top.onpointerup = up;
    top.onpointercancel = (e) => {
      pointers.delete(e.pointerId);
      pinch = undefined;
      start = undefined;
    };
    top.onpointerleave = () => setHover(undefined);
    return () => {
      stop = true;
      size.disconnect();
      intersection.disconnect();
      cancelAnimationFrame(frame);
      top.removeEventListener("wheel", wheel);
      top.onpointerdown = top.onpointermove = top.onpointerup = top.onpointercancel = top.onpointerleave = null;
    };
  }, [compact, retry, isWall]);
  useEffect(() => {
    if (wall || selected) setLens(wall ?? "dispatch");
    if (wall) {
      setPopover(false);
      setLayers(initialLayers);
    }
    command.current(!hub && !selected && (!wall || wall === "dispatch") ? "wide" : "fit");
  }, [selected, hub, crossBorder, wall]);
  const seek = (minutes: number) => {
    time.current = minutes;
    setNow(minutes);
    setPlaying(false);
  };
  const play = () => {
    if (now >= 180) {
      time.current = 0;
      setNow(0);
    }
    setPlaying(!playing);
  };
  const gateway = config.crossings.find((g) => g.id === hover?.gateway);
  const hubName = config.hubs.find((h) => h.id === hover?.hub)?.name;
  return (
    <div
      data-testid="fleet-map"
      data-lens={lens}
      className={cn(
        "relative isolate h-full overflow-hidden bg-[#142335] text-white",
        compact ? "overview-map" : "tracking-map",
      )}
    >
      <canvas ref={back} aria-hidden className="absolute inset-0 h-full w-full" />
      <canvas
        ref={front}
        aria-label="Simulated fleet positions. Drag to pan, click a truck or hub, or use the fleet directory."
        className={cn(
          "absolute inset-0 h-full w-full cursor-grab touch-none active:cursor-grabbing",
          compact && "max-md:pointer-events-none",
        )}
      />
      <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_100px_#030c1d55]" />
      {compact && <Link aria-label="Explore fleet" href="/fleet" className="absolute inset-0 touch-pan-y md:hidden" />}
      {compact && (
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-[#09172ae6] to-transparent px-4 pt-3.5 pb-8">
          <span className="flex items-center gap-2 text-sm font-semibold">
            <span className="h-2 w-2 rounded-full bg-teal-300 shadow-[0_0_0_4px_#2dd4bf21]" />
            {config.company.name === "Your Company" ? "Fleet overview" : config.company.name}
          </span>
          <Link
            className="pointer-events-auto flex items-center gap-1.5 rounded-md border border-white/20 bg-[#142335d9] px-2.5 py-1.5 text-xs font-medium hover:bg-[#284169]"
            href="/fleet"
          >
            <Maximize2 className="size-3.5" />
            Open map
          </Link>
        </div>
      )}
      <div
        className={cn(
          "absolute right-3 flex flex-col gap-1.5",
          wall ? "top-24 right-6" : compact ? "top-16 max-md:hidden" : "top-3 map-tools",
        )}
      >
        <button
          className={cn(mapButton, popover && "bg-blue-600")}
          title="Map layers"
          aria-label="Map layers"
          aria-expanded={popover}
          onClick={() => setPopover(!popover)}
        >
          <Layers3 className={icon} />
        </button>
        <button className={mapButton} title="Zoom in" aria-label="Zoom in" onClick={() => command.current("zoom", 1.6)}>
          <Plus className={icon} />
        </button>
        <button
          className={mapButton}
          title="Zoom out"
          aria-label="Zoom out"
          onClick={() => command.current("zoom", 1 / 1.6)}
        >
          <Minus className={icon} />
        </button>
        <button
          className={mapButton}
          title="Recenter map"
          aria-label="Recenter map"
          onClick={() => command.current(!hub && !selected && lens === "dispatch" ? "wide" : "fit")}
        >
          <Crosshair className={icon} />
        </button>
      </div>
      {handheld && !wall && !compact && (
        <Sheet open={popover} onOpenChange={setPopover} title="Map layers">
          <div className="px-4 pb-4 text-ink">
            <p className="pt-4 pb-2 text-xs font-semibold text-muted">Hub performance</p>
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(lenses).map(([key, label]) => (
                <button
                  key={key}
                  aria-pressed={lens === key}
                  className={cn(
                    "min-h-11 rounded-xl border text-sm font-semibold",
                    key === lens ? "border-accent bg-accent-soft text-accent" : "border-line",
                  )}
                  onClick={() => {
                    setLens(key as Lens);
                    setLayers({ ...layers, hubs: true });
                    command.current(key === "dispatch" ? "wide" : "home");
                    setPopover(false);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="mt-3 divide-y divide-line">
              {Object.entries(layerNames).map(([key, label]) => (
                <label key={key} className="flex min-h-12 items-center justify-between text-[15px] font-medium">
                  {label}
                  <input
                    type="checkbox"
                    role="switch"
                    className="toggle"
                    checked={layers[key as keyof Layers]}
                    onChange={(e) => setLayers({ ...layers, [key]: e.target.checked })}
                  />
                </label>
              ))}
            </div>
            <button
              className="mt-2 h-11 w-full rounded-xl bg-accent text-sm font-semibold text-accent-ink"
              onClick={() => setPopover(false)}
            >
              Done
            </button>
          </div>
        </Sheet>
      )}
      {popover && (!handheld || !!wall || !!compact) && (
        <div
          className={cn(
            "absolute z-10 w-48 rounded-xl border border-white/15 bg-[#132237]/95 p-3 shadow-xl backdrop-blur-md",
            wall ? "top-24 right-[65px]" : "top-14 right-[52px]",
          )}
        >
          <div className="mb-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">Map layers</div>
          <select
            aria-label="Map metric"
            value={lens}
            onChange={(e) => {
              setLens(e.target.value as Lens);
              setLayers({ ...layers, hubs: true });
              setPopover(false);
              command.current(e.target.value === "dispatch" ? "wide" : "home");
            }}
            className="mb-2 h-8 w-full cursor-pointer rounded-md border border-white/25 bg-[#192e48] px-1.5 text-xs text-white"
          >
            {Object.entries(lenses).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          {Object.entries(layerNames).map(([k, name]) => (
            <label
              key={k}
              className="flex cursor-pointer items-center justify-between gap-3 py-1.5 text-xs font-medium"
            >
              {name}
              <input
                type="checkbox"
                className="accent-blue-500"
                checked={layers[k as keyof Layers]}
                onChange={(e) => setLayers({ ...layers, [k]: e.target.checked })}
              />
            </label>
          ))}
        </div>
      )}
      {!compact && !wall && (
        <div className="map-switches absolute top-3 left-3 flex gap-2">
          {onExpand && (
            <button
              aria-label={expanded ? "Exit full screen" : "Full screen map"}
              title={expanded ? "Exit full screen" : "Full screen map"}
              className={mapButton}
              onClick={onExpand}
            >
              {expanded ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
            </button>
          )}
          {!selected && (
            <select
              value={lens}
              aria-label="Hub performance"
              className={cn(mapButton, "hidden w-auto max-w-[130px] cursor-pointer px-2 text-xs font-medium lg:flex")}
              onChange={(e) => {
                setLens(e.target.value as Lens);
                setLayers({ ...layers, hubs: true });
                command.current(e.target.value === "dispatch" ? "wide" : "home");
              }}
            >
              {Object.entries(lenses).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          )}
          <button
            className={cn(
              mapButton,
              "flex w-auto items-center gap-2 px-3 text-xs font-medium",
              selected && "max-lg:hidden",
            )}
            onClick={() => {
              if (!wide) setLens("dispatch");
              command.current(wide ? "home" : "wide");
            }}
          >
            <Maximize2 className="hidden size-3.5 lg:block" />
            {wide ? "Regional view" : "All corridors"}
          </button>
          {selected && (
            <button
              className={cn(
                mapButton,
                "flex w-auto items-center gap-2 px-3 text-xs font-medium",
                following && "bg-blue-600",
              )}
              aria-pressed={following}
              onClick={() => command.current(following ? "fit" : "follow")}
            >
              <LocateFixed className="size-3.5" />
              {following ? "Fit route" : "Follow #" + selected.unit}
            </button>
          )}
        </div>
      )}
      {expanded && selected && <AssetReference key={selected.unit} unit={selected} view="map" />}
      {hover && (
        <div
          style={{ left: "clamp(10px, " + (hover.x - 80) + "px, 100% - 200px)", top: Math.max(hover.y - 80, 10) }}
          className="pointer-events-none absolute w-[190px] rounded-lg border border-white/20 bg-[#0e1c2f] px-3 py-2 text-xs shadow-xl"
        >
          {hover.unit ? (
            <>
              <div className="flex items-center gap-2 font-semibold">
                <Truck className="size-3.5" style={{ color: colors[signal(hover.unit)] }} />#{hover.unit.unit} ·{" "}
                {statusNames[signal(hover.unit)]}
              </div>
              <div className="mt-1 text-[11px] text-slate-300">
                {hover.unit.load?.lane ?? "Returning to " + hover.unit.hub}
              </div>
            </>
          ) : gateway ? (
            <>
              <div className="font-semibold">{gateway.name} · {units.filter((u) => u.manifest?.crossing === gateway.name).length} loads</div>
              <div className="mt-1 text-[11px] text-slate-300">To {gateway.partner}, {gateway.country}</div>
            </>
          ) : (
            <>
              {hubName} · {units.filter((u) => u.hubId === hover.hub).length} units
            </>
          )}
        </div>
      )}
      <div
        className={cn(
          "map-timeline pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-2 px-4 pb-3",
          compact ? "bg-gradient-to-t from-[#061324] via-[#0a172abe] to-transparent pt-6" : "pt-2",
        )}
      >
        <div
          className={cn(
            "flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium",
            !compact && "w-fit rounded-md bg-[#0d1c2fd9] px-2.5 py-1.5",
          )}
        >
          {compact && (
            <button
              className={cn(mapButton, "pointer-events-auto mr-auto flex h-7 w-auto gap-1.5 px-2 text-[11px] max-md:h-8")}
              aria-label={playing ? "Pause playback" : "Start playback"}
              onClick={play}
            >
              {playing ? <Pause className="size-3 fill-current" /> : <Play className="size-3 fill-current" />}
              {clock(now)}
              <span className="hidden min-[410px]:inline"> · {speed}×</span>
            </button>
          )}
          {lens !== "dispatch" && (
            <button
              onClick={() => {
                setLens("dispatch");
                command.current("wide");
              }}
              className="pointer-events-auto text-white hover:underline"
            >
              {legend[lens]} ×
            </button>
          )}
          {lens === "dispatch" &&
            layers.units &&
            ["loaded", "empty", "late"].map((id) => (
              <span key={id} className="flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: colors[id] }} />
                {id === "loaded" ? (
                  <>
                    <span className="hidden sm:inline">On schedule</span>
                    <span className="sm:hidden">Loaded</span>
                  </>
                ) : id === "late" ? (
                  <>
                    <span className="md:hidden">Late</span>
                    <span className="hidden md:inline">{statusNames[id]}</span>
                  </>
                ) : (
                  statusNames[id]
                )}
              </span>
            ))}
        </div>
        {!compact && (
          <div className="map-playback pointer-events-auto flex items-center gap-3 rounded-xl border border-white/15 bg-[#0c1c2fe8] px-3 py-2.5 shadow-lg backdrop-blur-md">
            <button
              onClick={play}
              className="grid size-8 shrink-0 place-items-center rounded-full bg-white text-blue-950"
              aria-label={playing ? "Pause playback" : "Start playback"}
            >
              {playing ? <Pause className="size-3.5 fill-current" /> : <Play className="size-3.5 fill-current" />}
            </button>
            <div className="w-[74px] shrink-0 text-xs font-semibold">
              {clock(now)}
              <div className="text-[10px] font-normal text-slate-300">
                {now === 0 ? "Snapshot" : now < 0 ? "Replay" : "Projection"}
              </div>
            </div>
            <input
              aria-label="Minutes relative to dispatch snapshot"
              className="min-w-0 flex-1 cursor-pointer accent-sky-400"
              type="range"
              min={-180}
              max={180}
              value={now}
              onChange={(e) => seek(+e.target.value)}
            />
            <select
              aria-label="Playback speed"
              className="cursor-pointer bg-transparent text-xs font-semibold text-white [color-scheme:dark]"
              value={speed}
              onChange={(e) => setSpeed(+e.target.value)}
            >
              {[30, 120, 360, 900].map((n) => (
                <option key={n} value={n}>
                  {n}×
                </option>
              ))}
            </select>
            <button
              title="Restore snapshot"
              aria-label="Restore snapshot"
              className={mapButton}
              onClick={() => seek(0)}
            >
              <RotateCcw className={icon} />
            </button>
          </div>
        )}
      </div>
      {failed && (
        <button
          onClick={() => {
            setFailed(false);
            setRetry((v) => v + 1);
          }}
          className="absolute top-16 left-3 rounded-md bg-white px-3 py-2 text-xs text-ink"
        >
          Retry basemap
        </button>
      )}
    </div>
  );
}
