"use client";

import {
  Background,
  BaseEdge,
  type EdgeProps,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
  type ReactFlowInstance,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChartNoAxesCombined,
  CircleDollarSign,
  Container,
  Database,
  FileSpreadsheet,
  LockKeyhole,
  Maximize,
  Minus,
  Network,
  Plus,
  ShieldCheck,
  Truck,
  UserRound,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { systemById, type BadgeKind } from "@/lib/config";
import { canSeeDirector } from "@/lib/permissions";
import { useSession } from "@/lib/store/session";
import { cn } from "@/lib/utils";
import { bySource, controls, december, decemberClients, decemberFocus, decemberPhone } from "./december";
import { SystemMark } from "./SystemMark";
import {
  architecture,
  badgesOf,
  clients,
  dashedTool,
  matchesStatus,
  phoneBranch,
  requests,
  spotlight,
  type Point,
} from "./architecture";
import css from "./Architecture.module.css";

type MapData = Point & {
  current: boolean;
  sub?: string;
  subdued: boolean;
  highlight: boolean;
  sensitive: boolean;
  upgrade: boolean;
  branch: boolean;
  activeClient: boolean;
  restricted: boolean;
  locked: boolean;
  inspect: (id: string) => void;
  ports: { key: string; type: "source" | "target"; position: Position }[];
};
type MapNode = Node<MapData, "box">;

const layerIcons: Record<string, LucideIcon> = {
  internal: Network,
  sync: FileSpreadsheet,
  hr: LockKeyhole,
  data: Database,
  gateway: ShieldCheck,
  ceo: ChartNoAxesCombined,
  "d-operations": Truck,
  "d-finance": CircleDollarSign,
  "d-pricing": ChartNoAxesCombined,
  "d-safety": ShieldCheck,
  "d-crossborder": Container,
  "d-maintenance": Wrench,
};
const directions = {
  right: [Position.Right, Position.Left],
  down: [Position.Bottom, Position.Top],
  up: [Position.Top, Position.Bottom],
  left: [Position.Left, Position.Right],
};
function Services({ client, current }: { client: string; current: boolean }) {
  const group = (current ? decemberClients : clients).find((c) => c.name === client)!;
  return (
    <div className={css.serviceRows}>
      {group.tools.length > 0 && (
        <div className={css.icons}>
          {group.tools.map((t) => (
            <span
              key={t}
              title={t + (!current && dashedTool(client, t) ? " · dashed link" : "")}
              className={!current && dashedTool(client, t) ? css.unconfirmed : undefined}
            >
              <SystemMark id={t} size={27} current={current} />
              <span className="sr-only">{t}</span>
            </span>
          ))}
        </div>
      )}
      <div className={css.microsoft}>
        <SystemMark id="Microsoft 365" size={17} /> Microsoft 365
      </div>
      <div className={css.icons}>
        {group.office.map((t) => (
          <span key={t} title={t}>
            <SystemMark id={t} size={27} current={current} />
            <span className="sr-only">{t}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
function Box({ data: n }: NodeProps<MapNode>) {
  const Icon = n.locked ? LockKeyhole : (layerIcons[n.id] ?? UserRound);
  const spec = n.current ? bySource[n.id] : undefined;
  const branded =
    (n.current && n.id === "cloudflare") || n.kind === "client" || n.kind === "system" || n.kind === "mcp";
  if (n.kind === "caption")
    return (
      <div className={css.caption} data-stage={n.current ? n.id : undefined}>
        {n.title}
      </div>
    );
  return (
    <>
      {n.ports.map((p) => (
        <Handle
          key={p.key}
          id={p.key}
          type={p.type}
          position={p.position}
          isConnectable={false}
          style={{ opacity: 0 }}
        />
      ))}
      <button
        type="button"
        data-testid={"node-" + n.id}
        data-stage={spec?.stage}
        data-item={n.id}
        aria-haspopup={n.branch && n.kind === "client" ? undefined : "dialog"}
        aria-pressed={n.branch && n.kind === "client" ? n.activeClient : undefined}
        onClick={() => n.inspect(n.id)}
        className={cn(
          css.node,
          css[n.kind],
          n.subdued && css.subdued,
          n.highlight && css.highlight,
          (n.current ? spec?.stage === "request" : requests.includes(n.id)) && css.requested,
          n.restricted && css.restricted,
          n.upgrade && css.upgrade,
          n.sensitive && css.sensitive,
        )}
      >
        {n.kind === "services" ? (
          <>
            <span className="sr-only">{n.title} tools</span>
            <Services client={n.title} current={n.current} />
          </>
        ) : n.current && n.id === "mcp" && !n.branch ? (
          <>
            <span className={css.serverHead}>
              <SystemMark id="mcp" size={37} />
              <span>
                <strong>{n.title}</strong>
                <small>{n.sub}</small>
              </span>
            </span>
            {controls.map((c) => (
              <span className={css.control} key={c}>
                {c}
              </span>
            ))}
          </>
        ) : (
          <>
            {branded ? (
              <SystemMark
                current={n.current}
                id={spec?.mark ?? n.id}
                size={
                  n.kind === "mcp" ? 40 : n.id === "cloudflare" ? (n.branch ? 32 : 51) : n.kind === "client" ? 32 : 26
                }
              />
            ) : (
              <Icon className="shrink-0 text-muted" size={24} />
            )}
            <span className={css.identity}>
              <strong>{n.title}</strong>
              {n.sub && <span>{n.sub}</span>}
            </span>
            {n.sensitive && <LockKeyhole aria-label="Sensitive" size={14} className="ml-auto" />}
          </>
        )}
      </button>
    </>
  );
}
const nodeTypes = { box: Box };
// Keep the long production lines in the gutter, clear of the SQL nodes and labels.
function Supply({ id, sourceX, sourceY, targetX, targetY, style }: EdgeProps) {
  const path = `M${sourceX},${sourceY} C${sourceX + 48},${sourceY} ${sourceX + 30},${targetY} ${targetX},${targetY}`;
  return <BaseEdge id={id} style={style} path={path} />;
}
const edgeTypes = { supply: Supply };
const subFor = (point: Point, january: boolean) => {
  if (point.id === "soundcloud") return "Requested";
  if (point.width < 155 && point.id === "mcleod" && !january) return "January upgrade";
  if (point.id === "onprem_sql") return "Local reporting";
  const system = systemById(point.id);
  if (!system) return point.sub;
  const badges = badgesOf(system, january);
  return badges.includes("Upgrade in January")
    ? "Upgrade in January"
    : badges.includes("Sensitive") && !badges.includes("Write-restricted")
      ? "Sensitive"
      : badges[0];
};
type Props = {
  current?: boolean;
  branch: boolean;
  client: string;
  chooseClient: (client: string) => void;
  proposed: boolean;
  focus: string;
  filter: BadgeKind | "";
  sensitivity: boolean;
  january: boolean;
  inspect: (id: string) => void;
  reset: () => void;
};

export function ArchitectureCanvas({
  current = false,
  branch,
  client,
  chooseClient,
  proposed,
  focus,
  filter,
  sensitivity,
  january,
  inspect,
  reset,
}: Props) {
  const role = useSession((s) => s.role);
  const { nodes: points, links } = useMemo(
    () =>
      current
        ? branch
          ? decemberPhone(focus, client, proposed)
          : december(proposed)
        : branch
          ? phoneBranch(focus, client)
          : architecture(proposed),
    [current, proposed, branch, focus, client],
  );
  const [api, setApi] = useState<ReactFlowInstance<MapNode, Edge>>();
  const [zoom, setZoom] = useState(1);
  const [hover, setHover] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  const trace = current ? decemberFocus : spotlight;
  const group = useMemo(
    () => trace(branch ? "all" : focus, points, proposed),
    [focus, points, proposed, branch, trace],
  );

  const fit = useCallback(
    (all = false) => {
      const host = panel.current;
      if (!api || !host || host.clientWidth === 0 || host.clientHeight === 0) return;
      const visible = points.filter((n) => all || group.has(n.id));
      if (!visible.length) return;
      const left = Math.min(...visible.map((p) => p.x)),
        top = Math.min(...visible.map((p) => p.y));
      const right = Math.max(...visible.map((p) => p.x + p.width)),
        bottom = Math.max(...visible.map((p) => p.y + p.height));
      const gap = host.clientWidth < 600 ? 13 : 20;
      const z = Math.min(
        1.55,
        (host.clientWidth - 2 * gap) / (right - left),
        (host.clientHeight - 2 * gap) / (bottom - top),
      );
      const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 260;
      void api.setViewport(
        { x: (host.clientWidth - (left + right) * z) / 2, y: (host.clientHeight - (top + bottom) * z) / 2, zoom: z },
        { duration: all ? duration : 0 },
      );
    },
    [api, group, points],
  );
  useEffect(() => {
    if (!panel.current || !api) return;
    fit();
    const observer = new ResizeObserver(() => fit());
    observer.observe(panel.current);
    return () => observer.disconnect();
  }, [fit, api]);

  const { nodes, edges } = useMemo(() => {
    const clientHover = hover.replace(/^tools-/, "");
    const hoverSet = !branch && hover && hover !== "mcp" ? trace(clientHover, points, proposed) : null;
    const nodes: MapNode[] = points.map((p) => {
      const s = systemById(p.id);
      const ports: MapData["ports"] = [];
      for (const l of links) {
        const [out, incoming] = directions[l.direction];
        if (l.from === p.id && !ports.some((v) => v.key === "from" + out))
          ports.push({ key: "from" + out, type: "source", position: out });
        if (l.to === p.id && !ports.some((v) => v.key === "to" + incoming))
          ports.push({ key: "to" + incoming, type: "target", position: incoming });
      }
      const match = current || matchesStatus(p.id, filter, january);
      const locked =
        (p.kind === "director" && !canSeeDirector(role, p.id.slice(2))) || (p.id === "p-owner" && role !== "ceo");
      return {
        id: p.id,
        type: "box",
        position: { x: p.x, y: p.y },
        width: p.width,
        height: p.height,
        style: { pointerEvents: p.kind === "caption" ? "none" : "auto" },
        data: {
          ...p,
          current,
          ports,
          branch,
          activeClient: client === p.id,
          sub: locked ? "Access restricted" : current ? p.sub : subFor(p, january),
          inspect: !current && branch && p.kind === "client" && p.id !== client ? chooseClient : inspect,
          subdued: !group.has(p.id) || !match,
          highlight: branch
            ? p.id === client
            : (!!filter && match) || (focus !== "all" && group.has(p.id) && p.id !== "mcp"),
          locked,
          sensitive: current ? !!bySource[p.id]?.permission : sensitivity && !!s?.sensitive,
          restricted: !current && s?.access === "write_restricted",
          upgrade: !current && january && !!s?.january,
        },
      };
    });
    const edges: Edge[] = links.map((l) => {
      const [out, incoming] = directions[l.direction];
      const inFocus = group.has(l.from) && group.has(l.to);
      const hot = branch
        ? l.to === client || l.from === client
        : inFocus && (hoverSet ? hoverSet.has(l.from) && hoverSet.has(l.to) : focus !== "all");
      return {
        id: l.from + "-" + l.to,
        type: current && !branch && l.style === "live" ? "supply" : "default",
        source: l.from,
        target: l.to,
        sourceHandle: "from" + out,
        targetHandle: "to" + incoming,
        animated:
          current &&
          hot &&
          !["trial", "off"].includes(l.style) &&
          typeof window !== "undefined" &&
          !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        style: {
          stroke: current
            ? ((
                {
                  live: "var(--good)",
                  off: "var(--warn)",
                  next: "var(--next-path)",
                  via: "var(--indirect)",
                  trial: "var(--muted)",
                } as Record<string, string>
              )[l.style] ?? "var(--accent)")
            : hot
              ? "var(--accent)"
              : l.style === "restricted"
                ? "var(--bad)"
                : l.style === "proposed"
                  ? "var(--accent)"
                  : l.style === "via"
                    ? "var(--s1)"
                    : "var(--map-wire)",
          strokeWidth: hot ? 3.4 : 1.85,
          opacity: inFocus ? (hoverSet && !hot ? 0.46 : 1) : 0.18,
          strokeDasharray:
            (current && ["trial", "off", "next", "proposed"].includes(l.style)) ||
            l.style === "sync" ||
            l.style === "restricted"
              ? "5 5"
              : undefined,
          transition: "stroke 130ms ease, opacity 130ms ease",
        },
      };
    });
    return { nodes, edges };
  }, [
    current,
    trace,
    focus,
    filter,
    points,
    inspect,
    january,
    sensitivity,
    role,
    links,
    group,
    hover,
    proposed,
    branch,
    client,
    chooseClient,
  ]);

  return (
    <div
      className={cn(css.canvas, branch && css.branch, current && css.current)}
      data-testid="system-map"
      data-demo="system-map"
    >
      <div className={css.viewport} ref={panel}>
        <ReactFlow<MapNode, Edge>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          minZoom={0.12}
          maxZoom={2.25}
          nodesDraggable={false}
          nodesConnectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          elementsSelectable={false}
          onInit={setApi}
          onMove={(_, v) => setZoom(v.zoom)}
          onNodeMouseEnter={(_, n) => setHover(n.id)}
          onNodeMouseLeave={() => setHover("")}
          panOnDrag
          zoomOnPinch
          zoomOnScroll
        >
          <Background color="var(--line-strong)" gap={21} size={1.1} />
        </ReactFlow>
      </div>
      <div className={css.footer}>
        <div className={css.tips}>
          <span className="hidden sm:inline">Drag to pan · Scroll to zoom · </span>
          <span className="sm:hidden">Pinch to zoom</span>
          <span className="hidden sm:inline">Choose a card for details</span>
        </div>
        <div className={css.zoom}>
          <button type="button" aria-label="Zoom out" disabled={!api || zoom <= 0.12} onClick={() => api?.zoomOut()}>
            <Minus size={17} />
          </button>
          <span>{Math.round(zoom * 100)}%</span>
          <button type="button" aria-label="Zoom in" disabled={!api || zoom >= 2.25} onClick={() => api?.zoomIn()}>
            <Plus size={17} />
          </button>
          <button
            type="button"
            data-testid="map-fit"
            aria-label={branch ? "Fit current path" : "Fit whole map"}
            onClick={() => {
              if (!branch) reset();
              fit(true);
            }}
          >
            <Maximize size={16} /> Fit
          </button>
        </div>
      </div>
    </div>
  );
}
