"use client";

import {
  Background,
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
function Services({ client }: { client: string }) {
  const group = clients.find((c) => c.name === client)!;
  return (
    <div className={css.serviceRows}>
      {group.tools.length > 0 && (
        <div className={css.icons}>
          {group.tools.map((t) => (
            <span
              key={t}
              title={t + (dashedTool(client, t) ? " · dashed link" : "")}
              className={dashedTool(client, t) ? css.unconfirmed : undefined}
            >
              <SystemMark id={t} size={27} />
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
            <SystemMark id={t} size={27} />
            <span className="sr-only">{t}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
function Box({ data: n }: NodeProps<MapNode>) {
  const Icon = n.locked ? LockKeyhole : (layerIcons[n.id] ?? UserRound);
  const branded = n.kind === "client" || n.kind === "system" || n.kind === "mcp";
  if (n.kind === "caption") return <div className={css.caption}>{n.title}</div>;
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
        aria-haspopup={n.branch && n.kind === "client" ? undefined : "dialog"}
        aria-pressed={n.branch && n.kind === "client" ? n.activeClient : undefined}
        onClick={() => n.inspect(n.id)}
        className={cn(
          css.node,
          css[n.kind],
          n.subdued && css.subdued,
          n.highlight && css.highlight,
          requests.includes(n.id) && css.requested,
          n.restricted && css.restricted,
          n.upgrade && css.upgrade,
          n.sensitive && css.sensitive,
        )}
      >
        {n.kind === "services" ? (
          <>
            <span className="sr-only">{n.title} tools</span>
            <Services client={n.title} />
          </>
        ) : (
          <>
            {branded ? (
              <SystemMark id={n.id} size={n.kind === "mcp" ? 40 : n.kind === "client" ? 34 : 27} />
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
    () => (branch ? phoneBranch(focus, client) : architecture(proposed)),
    [proposed, branch, focus, client],
  );
  const [api, setApi] = useState<ReactFlowInstance<MapNode, Edge>>();
  const [zoom, setZoom] = useState(1);
  const [hover, setHover] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  const group = useMemo(() => spotlight(branch ? "all" : focus, points, proposed), [focus, points, proposed, branch]);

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
    const hoverSet = !branch && hover && hover !== "mcp" ? spotlight(clientHover, points, proposed) : null;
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
      const match = matchesStatus(p.id, filter, january);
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
          ports,
          branch,
          activeClient: client === p.id,
          sub: locked ? "Access restricted" : subFor(p, january),
          inspect: branch && p.kind === "client" && p.id !== client ? chooseClient : inspect,
          subdued: !group.has(p.id) || !match,
          highlight: branch
            ? p.id === client
            : (!!filter && match) || (focus !== "all" && group.has(p.id) && p.id !== "mcp"),
          locked,
          sensitive: sensitivity && !!s?.sensitive,
          restricted: s?.access === "write_restricted",
          upgrade: january && !!s?.january,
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
        source: l.from,
        target: l.to,
        sourceHandle: "from" + out,
        targetHandle: "to" + incoming,
        style: {
          stroke: hot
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
          strokeDasharray: l.style === "sync" || l.style === "restricted" ? "5 5" : undefined,
          transition: "stroke 130ms ease, opacity 130ms ease",
        },
      };
    });
    return { nodes, edges };
  }, [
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
    <div className={cn(css.canvas, branch && css.branch)} data-testid="system-map" data-demo="system-map">
      <div className={css.viewport} ref={panel}>
        <ReactFlow<MapNode, Edge>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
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
