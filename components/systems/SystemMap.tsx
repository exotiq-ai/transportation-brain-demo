"use client";
import { Background, Controls, Handle, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Network, Database, Server, ShieldCheck, UserRound, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Page } from "@/components/layout/AppShell";
import { categoryIcon, ConnBadge } from "@/components/shared/bits";
import { Card, SegTabs, Sheet } from "@/components/ui";
import { config, directorBySlug, type BadgeKind, type SystemConfig } from "@/lib/config";
import { useSession } from "@/lib/store/session";
import { useCompact } from "@/components/shared/useCompact";
import { MobileArchitecture } from "./MobileArchitecture";
import { DesktopClients, SourceExplorer, TryRead } from "./SourceExplorer";
import { cn } from "@/lib/utils";

type NodeData = {
  kind: "system" | "layer" | "brain" | "director" | "people"; title: string; sub?: string; badges?: BadgeKind[]; category?: string;
  dim?: boolean; changed?: boolean; sensitive?: boolean; selected?: boolean; sysId?: string;
};
const ACCESS: Record<SystemConfig["access"], string> = { read: "Read", via_mcleod: "Read, through McLeod", write_restricted: "Read only here. Writes are restricted and go to approvals.", not_connected: "Not connected" };
const LAYERS: Record<string, { title: string; text: string; more: string }> = {
  data: { title: "Data layer", text: "One place where a KPI is defined once, so every agent and every dashboard returns the same number.", more: "In this prototype that is one small set of KPI functions. Deadhead on the CEO Brief, on the Operations page, and in a chat answer all come from the same function." },
  gateway: { title: "Gateway: roles + audit", text: "Every request carries a role. Every call is logged. Write actions require a person.", more: "In this prototype that is the tool registry. It is why a VP is refused payroll, why an eManifest lands in approvals, and why every call shows up in the audit log." },
};
const badgesOf = (s: SystemConfig, january: boolean) => (january && s.badgesAfterJanuary ? s.badgesAfterJanuary : s.badges);

function Box({ data }: NodeProps<Node<NodeData>>) {
  const Icon = data.kind === "system" ? categoryIcon(data.category ?? "") : data.kind === "layer" ? (data.title.startsWith("Data") ? Database : ShieldCheck) : data.kind === "brain" ? Network : data.kind === "director" ? Server : data.title === "Owner" ? UserRound : Users;
  const layer = data.kind === "layer";
  return (
    <div data-testid={data.sysId ? `node-${data.sysId}` : undefined} className={cn(
      "rounded-lg border bg-panel px-2.5 py-1.5 text-left transition-opacity", data.kind === "system" ? "w-[250px]" : layer ? "w-[168px] border-2 border-dashed border-accent py-4" : "w-[150px]",
      data.kind === "brain" && "border-2 border-accent", data.kind !== "brain" && !layer && "border-line-strong", data.dim && "opacity-25",
      data.sensitive && "ring-2 ring-sim ring-offset-1 ring-offset-bg", data.changed && "ring-2 ring-good ring-offset-1 ring-offset-bg", data.selected && "border-accent shadow-md")}>
      <Handle type="target" position={Position.Left} className="!h-1 !w-1 !border-0 !bg-line-strong" />
      <div className="flex items-center gap-1.5">
        <Icon aria-hidden className={cn("h-3.5 w-3.5 shrink-0", layer || data.kind === "brain" ? "text-accent" : "text-muted")} />
        <span className={cn("text-[12px] font-semibold text-ink", data.kind === "system" ? "shrink-0" : "truncate")}>{data.title}</span>
        {data.kind === "system" && <span className="ml-auto truncate pl-1 text-[10px] text-muted">{data.category}</span>}
      </div>
      {data.kind === "system" && <div className="mt-1 flex gap-1">{data.badges?.map((b) => <ConnBadge key={b} kind={b} />)}</div>}
      {data.sub && <div className="mt-0.5 truncate text-[10px] text-muted">{data.sub}</div>}
      {layer && <div className="mt-2"><ConnBadge kind="Proposed" /></div>}
            <Handle type="source" position={Position.Right} className="!h-1 !w-1 !border-0 !bg-line-strong" />
    </div>
  );
}
const nodeTypes = { box: Box };

export function SystemMap() {
  const [view,setView]=useState<"explorer"|"architecture">("explorer");
  const compact = useCompact("(max-width: 1023px)");
  const router=useRouter();
  const role=useSession(s=>s.role);
  const january = useSession((s) => s.january);
  const setJanuary = useSession((s) => s.setJanuary);
  const [filter, setFilter] = useState<BadgeKind | "">("");
  const [sensitivity, setSensitivity] = useState(false);
  const [sel, setSel] = useState<string | null>(null);

  const { nodes, edges } = useMemo(() => {
    const nodes: Node<NodeData>[] = [];
    const edges: Edge[] = [];
    const ROW = 66;
    const midY = ((config.systems.length - 1) * ROW) / 2;
    const edge = (a: string, b: string, dashed = false): Edge => ({ id: `${a}-${b}`, source: a, target: b, style: { stroke: "var(--line-strong)", strokeWidth: 1.2, strokeDasharray: dashed ? "4 4" : undefined } });
    // Systems reached through McLeod sit directly under it, indented.
    const ordered = config.systems.filter((s) => s.access !== "via_mcleod").flatMap((s) => (s.id === "mcleod" ? [s, ...config.systems.filter((x) => x.access === "via_mcleod")] : [s]));
    ordered.forEach((s, i) => {
      const badges = badgesOf(s, january);
      const via = s.access === "via_mcleod";
      nodes.push({ id: s.id, type: "box", position: { x: via ? -300 : 0, y: i * ROW }, data: {
        kind: "system", title: s.name, category: s.categoryConfirmed ? s.category : `${s.category} (unconfirmed)`, badges, sysId: s.id, selected: sel === s.id,
        dim: !!filter && !badges.includes(filter), sensitive: sensitivity && !!s.sensitive, changed: january && !!s.january,
      } });
      if(via)edges.push(edge(s.id,"mcleod"));
      else if(s.access!=="not_connected") edges.push(edge(s.id, "data"));
      if(s.id==="xpertfuel")edges.push(edge("xpertfuel","onprem_sql",true));
    });
    nodes.push({ id: "data", type: "box", position: { x: 370, y: midY - 60 }, data: { kind: "layer", title: "Data layer", sub: "KPIs defined once", selected: sel === "data", dim: !!filter && filter !== "Proposed" } });
    nodes.push({ id: "gateway", type: "box", position: { x: 620, y: midY - 60 }, data: { kind: "layer", title: "Gateway", sub: "Roles + audit", selected: sel === "gateway", dim: !!filter && filter !== "Proposed" } });
    nodes.push({ id: "ceo", type: "box", position: { x: 870, y: midY - 28 }, data: { kind: "brain", title: config.ceoAgent.name, sub: "Sees every director", dim: !!filter } });
    edges.push({...edge("data","gateway"),style:{stroke:"var(--accent)",strokeWidth:2}}, {...edge("gateway","ceo"),style:{stroke:"var(--accent)",strokeWidth:2}});
    const dStart = midY - ((config.directors.length - 1) * 72) / 2 - 20;
    config.directors.forEach((d, i) => {
      nodes.push({ id: `d-${d.slug}`, type: "box", position: { x: 1100, y: dStart + i * 72 }, data: { kind: "director", title: d.name, sub: d.agents.length+" agents", dim: !!filter } });
      edges.push(edge("ceo", `d-${d.slug}`));
    });
    nodes.push({ id: "p-owner", type: "box", position: { x: 1330, y: midY - 70 }, data: { kind: "people", title: "Owner", sub: "CEO role", dim: !!filter } });
    nodes.push({ id: "p-leaders", type: "box", position: { x: 1330, y: midY + 14 }, data: { kind: "people", title: "Department heads", sub: "One role each", dim: !!filter } });
    edges.push(edge("ceo", "p-owner"), edge("d-operations", "p-leaders"));
    return { nodes, edges };
  }, [january, filter, sensitivity, sel]);

  const sys = config.systems.find((s) => s.id === sel);
  const layer = sel ? LAYERS[sel] : undefined;
  const allBadges: BadgeKind[] = ["Connected", "Via McLeod", "Upgrade in January", "Write-restricted", "Sensitive", "Requested", "Proposed"];
  return (
    <Page title="System Map" sub={compact ? undefined : "Inspect each source, try a simulated read or follow the data into a department."} right={
      <div className="max-lg:w-full max-lg:[&_[role=tablist]]:flex max-lg:[&_[role=tablist]]:rounded-xl max-lg:[&_[role=tab]]:rounded-lg max-lg:[&_[role=tab]]:min-h-11 max-lg:[&_[role=tab]]:flex-1">
        <SegTabs label="System view" value={view} onChange={v=>{setView(v);setFilter("");}} tabs={[{id:"explorer",label:"Source explorer"},{id:"architecture",label:"Architecture"}]}/>
      </div>
    }>
      <div className="mb-3 flex flex-wrap items-center gap-3 max-lg:gap-y-2 max-lg:[&_[role=tablist]]:w-full max-lg:[&_[role=tablist]]:rounded-xl max-lg:[&_[role=tab]]:rounded-lg max-lg:[&_[role=tab]]:min-h-11 max-lg:[&_[role=tab]]:flex-1">
        <SegTabs label="When" value={january ? "after" : "today"} onChange={(v) => setJanuary(v === "after")} tabs={[{ id: "today", label: "Today" }, { id: "after", label: compact ? "After January" : "After January upgrades" }]} />
        <label className="flex items-center gap-1.5 text-sm text-ink-2 max-lg:min-w-0 max-lg:flex-1">
          <span className="max-lg:sr-only">Status</span>
          <select data-testid="status-filter" value={filter} onChange={(e) => setFilter(e.target.value as BadgeKind | "")} className="h-8 rounded-md border border-line-strong bg-panel px-2 text-sm max-lg:h-11 max-lg:w-full max-lg:min-w-0 max-lg:rounded-lg max-lg:text-base">
            <option value="">{compact ? "All statuses" : "All"}</option>
            {allBadges.filter(b=>(view==="architecture" && !compact)||b!=="Proposed").map((b) => <option key={b}>{b}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-ink-2 max-lg:min-h-11">
          <input type="checkbox" data-testid="sensitivity-toggle" checked={sensitivity} onChange={(e) => setSensitivity(e.target.checked)} className="accent-accent max-lg:size-5" />
          {compact ? "Flag sensitive" : "Show data sensitivity"}
        </label>
        {!compact && <span className="ml-auto text-xs text-muted">Select a source for details.</span>}
      </div>
      {compact ? january && <p className="mb-3 text-[13px] text-muted">Green marks expected upgrades. Sample records stay the same.</p> : (
        <p className="mb-3 text-[13px] text-ink-2">Status reflects the shared diagram. Upgrade changes are illustrative and do not change the sample records.{january && <span className="ml-1 font-medium text-good">Showing the expected state after the upgrades. Green outlines mark what changes. Exactly what opens up is a discovery item.</span>}</p>
      )}
      {view==="explorer"?<SourceExplorer compact={compact} select={setSel} filter={filter} sensitive={sensitivity}/>:compact ? (
        <MobileArchitecture filter={filter} sensitivity={sensitivity} select={setSel} />
      ) : <>
      <DesktopClients/>
      <h2 className="mb-2 text-base font-semibold">Proposed architecture</h2>
      <Card data-demo="system-map" data-testid="system-map" className="h-[720px] overflow-hidden">
        <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView fitViewOptions={{ padding: 0.04 }} minZoom={0.4} maxZoom={1.5} nodesDraggable={false} nodesConnectable={false} elementsSelectable
          onNodeClick={(_,n)=>{
            if(n.id.startsWith("d-"))router.push("/directors/"+n.id.slice(2));
            else if(n.id==="ceo"||n.id==="p-owner")router.push("/");
            else if(n.id==="p-leaders")router.push(role==="ceo"?"/directors":"/directors/operations");
            else setSel(n.id);
          }} proOptions={{ hideAttribution: true }}>
          <Controls showInteractive={false}/>
          <Background color="var(--grid)" gap={20} />
        </ReactFlow>
      </Card>
      <div className="mt-2 grid grid-cols-6 gap-2 text-center text-[11px] font-medium text-muted"><span>Source systems</span><span>Data layer</span><span>Gateway</span><span>AI CEO</span><span>Directors</span><span>People</span></div></>}

      <Sheet open={!!sys || !!layer} onOpenChange={(v) => !v && setSel(null)} title={sys?.name ?? layer?.title ?? ""} description={sys ? `${sys.category}${sys.categoryConfirmed ? "" : " (category not confirmed)"}` : "Proposed layer"} testId="system-panel" width="max-w-md">
        {layer && (
          <div className="space-y-3 px-5 py-5 text-sm text-ink-2">
            <ConnBadge kind="Proposed" />
            <p className="text-[15px] leading-relaxed font-medium text-ink">{layer.text}</p>
            <p>{layer.more}</p>
          </div>
        )}
        {sys && <TryRead key={sys.id+role} system={sys} close={()=>setSel(null)}/>}
        {sys && (
          <dl className="space-y-4 px-5 py-5 text-sm text-ink-2">
            <div className="flex flex-wrap gap-1.5" data-testid="panel-badges">{badgesOf(sys, january).map((b) => <ConnBadge key={b} kind={b} />)}</div>
            <div><dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">What it holds</dt><dd className="mt-0.5">{sys.holds}</dd>{sys.note && <dd className="mt-1 text-xs">{sys.note}</dd>}</div>
            <div><dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">Access</dt><dd className="mt-0.5">{ACCESS[sys.access]}{sys.onPrem ? " On-premises." : ""}</dd></div>
            <div><dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">KPIs that depend on it</dt><dd className="mt-0.5">{sys.kpis.length ? sys.kpis.join(", ") : "None yet."}</dd></div>
            <div><dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">Directors that use it</dt><dd className="mt-0.5">{sys.directors.length ? sys.directors.map((d) => directorBySlug(d)?.name).join(", ") : "None yet."}</dd></div>
            <div><dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">What changes in January</dt><dd className="mt-0.5">{sys.january ?? "Nothing expected."}</dd></div>
            {sys.degradedTools && <div><dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">Limited today</dt>{Object.values(sys.degradedTools).map((r) => <dd key={r} className="mt-0.5">{r}</dd>)}</div>}
          </dl>
        )}
      </Sheet>
    </Page>
  );
}
