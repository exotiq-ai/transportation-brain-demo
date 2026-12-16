"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Expand, Shrink, GitCompareArrows, Route } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useCompact } from "@/components/shared/useCompact";
import { Button, SegTabs } from "@/components/ui";
import { type BadgeKind } from "@/lib/config";
import { useSession } from "@/lib/store/session";
import { cn } from "@/lib/utils";
import { architecture, clients, focusChoices, requests } from "./architecture";
import { ArchitectureCanvas } from "./ArchitectureCanvas";
import { MapDetails } from "./MapDetails";
import { ConnectionDetails, ConnectionDirectory } from "./ConnectionDetails";
import { OriginalMap } from "./OriginalMap";
import { december, decemberClients, bySource } from "./december";
import css from "./Architecture.module.css";

const statuses: BadgeKind[] = [
  "Connected",
  "Via McLeod",
  "Upgrade in January",
  "Write-restricted",
  "Sensitive",
  "Requested",
  "Proposed",
];
type MapView = "architecture" | "proposed" | "explorer";

export function SystemMap() {
  const [view, setView] = useState<MapView>("architecture");
  const [archived, setArchived] = useState(false);
  const [full, setFull] = useState(false);
  const [choice, setFocus] = useState("auto");
  const [client, setClient] = useState("Claude");
  const [filter, setFilter] = useState<BadgeKind | "">("");
  const [sensitive, setSensitive] = useState(false);
  const [selected, select] = useState("");
  const january = useSession((s) => s.january);
  const setJanuary = useSession((s) => s.setJanuary);
  const compact = useCompact("(max-width: 1023px)");
  const phone = useCompact();
  const proposed = view === "proposed";
  const directory = view === "explorer";
  const current = !archived || proposed || directory;
  const decemberBranch = current && phone && (!!bySource[choice] || choice === "auto" || choice === "requested");

  const portrait = phone && view === "architecture";
  const focus = choice === "auto" ? (portrait || decemberBranch ? "mcleod" : "all") : choice;
  const branch = current
    ? decemberBranch
    : portrait &&
      !["all", "sources", "usage", "fuel", "customs", "payroll"].includes(focus) &&
      !clients.some((c) => c.name === focus);
  const noClient =
    branch &&
    (current
      ? proposed || focus === "requested" || ["off", "next", "request"].includes(bySource[focus]?.stage ?? "")
      : requests.includes(focus) || ["requested", "onprem_sql", "sync", "hr"].includes(focus));
  const { nodes } = useMemo(() => (current ? december(proposed) : architecture(false)), [current, proposed]);
  const detail = nodes.find((n) => n.id === selected);
  const toggle = useRef<HTMLButtonElement>(null);
  const clear = () => {
    setFocus("auto");
    setFilter("");
  };
  const change = (newView: MapView) => {
    clear();
    select("");
    setArchived(false);
    setView(newView);
  };
  const follow = (id: string) => {
    select("");
    setFilter("");
    if (directory || (proposed && decemberClients.some((c) => c.name === id))) setView("architecture");
    if (current && phone && decemberClients.some((c) => c.name === id)) {
      setClient(id);
      setFocus("mcleod");
      return;
    }
    if (phone && clients.some((c) => c.name === id)) {
      setClient(id);
      setFocus("auto");
    } else setFocus(id);
  };
  const pilot = () => {
    if (directory) setView("architecture");
    setArchived(false);
    setFocus("pilot");
    select("pilot");
  };
  const tabs = (
    <div className={css.tabs}>
      <SegTabs
        label="System view"
        value={view}
        onChange={change}
        tabs={[
          { id: "architecture", label: "Architecture" },
          { id: "proposed", label: "Proposed OS" },
          { id: "explorer", label: phone ? "Directory" : "Source explorer" },
        ]}
      />
    </div>
  );

  const body = (
    <>
      <div className={css.screenHeader}>
        {full ? (
          <Dialog.Title className="text-xl font-semibold tracking-tight">System Map</Dialog.Title>
        ) : (
          <h1 className="text-[25px] font-semibold tracking-[-.04em]">System Map</h1>
        )}
        <div className="ml-auto flex items-center gap-3">
          {!phone && tabs}
          <Button
            ref={toggle}
            data-testid="map-fullscreen"
            variant={full ? "outline" : "primary"}
            onClick={() => {
              if (directory && !full) change("architecture");
              setFull(!full);
            }}
            className="max-md:h-11"
          >
            {full ? (
              <>
                <Shrink size={16} />
                Exit full screen
              </>
            ) : (
              <>
                <Expand size={16} />
                Full screen
              </>
            )}
          </Button>
        </div>
        {phone && tabs}
      </div>
      <div className={css.statusTools}>
        <div className={css.viewTabs + " flex items-center gap-2"}>
          {!proposed && !directory ? (
            <SegTabs
              label="Map version"
              value={current ? "december" : "november"}
              onChange={(value) => {
                setArchived(value === "november");
                clear();
                select("");
                setJanuary(false);
                setClient("Claude");
              }}
              tabs={[
                { id: "december", label: compact ? "Dec 10" : "Dec 10 · Latest" },
                { id: "november", label: "Nov 20" },
              ]}
            />
          ) : (
            <span className="mr-auto text-[13px] font-semibold text-muted">
              {proposed ? "Proposed pilot" : "Source access"} · Dec 10
            </span>
          )}
          <Button
            variant="outline"
            className="gap-1.5"
            onClick={() => {
              if (!current) {
                setArchived(false);
                clear();
              }
              select("compare");
            }}
            data-testid="compare-maps"
          >
            <GitCompareArrows size={16} />
            {compact ? "Changes" : "What changed"}
          </Button>
          {!proposed && !directory && <OriginalMap current={current} />}
        </div>
        {current && !directory && (
          <>
            <div className="flex items-center gap-2 max-md:contents">
              <select
                className={css.select}
                aria-label="Map focus"
                data-testid="map-focus"
                value={focus}
                onChange={(e) => setFocus(e.target.value)}
              >
                <option value="all">Whole map</option>
                <option value="pilot">Capacity pilot</option>
                <option value="production">In production</option>
                <option value="access">Restricted access</option>
                <option value="off">Off or mock</option>
                <option value="next">Next · Read-only SQL</option>
                <option value="requested">Requests</option>
                <option value="fuel">Fuel sources</option>
                <option value="usage">{proposed ? "Operating roles" : "AI clients & tools"}</option>
                {!proposed && <option value="internal">Internal apps</option>}
                <optgroup label="Trace a source">
                  {nodes
                    .filter((n) => n.kind === "system")
                    .map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.title}
                      </option>
                    ))}
                </optgroup>
                {!proposed && !phone && (
                  <optgroup label="AI clients">
                    {decemberClients.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              {branch && !noClient ? (
                <select
                  className={css.select}
                  aria-label="Desktop client"
                  value={client}
                  onChange={(e) => setClient(e.target.value)}
                >
                  {decemberClients.map((c) => (
                    <option key={c.name}>{c.name}</option>
                  ))}
                  <option value="internal">Internal apps</option>
                </select>
              ) : (
                <Button variant="outline" onClick={pilot} data-testid="trace-pilot">
                  <Route size={15} />
                  {compact ? "Trace pilot" : "Trace a decision"}
                </Button>
              )}
            </div>
          </>
        )}
      </div>
      {!current && (
        <div className={css.toolbar}>
          <SegTabs
            label="When"
            value={january ? "after" : "today"}
            onChange={(v) => setJanuary(v === "after")}
            tabs={[
              { id: "today", label: "As drawn" },
              { id: "after", label: "Upgrade preview" },
            ]}
          />
          <div className={css.filters}>
            {!directory && (
              <select
                aria-label="Map focus"
                data-testid="map-focus"
                className={css.select}
                value={focus}
                onChange={(e) => {
                  setFocus(e.target.value);
                  setFilter("");
                }}
              >
                {focusChoices
                  .filter(([id]) => !portrait || ["all", "requested"].includes(id))
                  .map(([id, name]) => (
                    <option value={id} key={id}>
                      {proposed && id === "usage" ? "Departments" : name}
                    </option>
                  ))}
                {!proposed && !portrait && (
                  <optgroup label="Desktop clients">
                    {clients.map((c) => (
                      <option key={c.name}>{c.name}</option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Trace a source">
                  {nodes
                    .filter((n) => n.kind === "system" || n.kind === "report")
                    .map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.title}
                      </option>
                    ))}
                </optgroup>
              </select>
            )}
            {noClient ? (
              <button
                type="button"
                className="min-h-11 text-sm font-semibold text-accent"
                onClick={() => setFocus("all")}
              >
                View whole map
              </button>
            ) : portrait && branch ? (
              <select
                className={css.select}
                aria-label="Desktop client"
                value={client}
                onChange={(e) => setClient(e.target.value)}
              >
                {clients.map((c) => (
                  <option key={c.name}>{c.name}</option>
                ))}
              </select>
            ) : (
              <select
                className={css.select}
                aria-label="Status"
                data-testid="status-filter"
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value as BadgeKind | "");
                  setFocus("all");
                }}
              >
                <option value="">All statuses</option>
                {statuses
                  .filter((b) => b !== "Proposed" || proposed)
                  .map((b) => (
                    <option key={b}>{b}</option>
                  ))}
              </select>
            )}
            <label
              className={cn(
                "flex min-h-9 items-center gap-2 text-[13px] text-ink-2 max-md:min-h-11",
                !directory && "max-md:hidden",
              )}
            >
              <input
                type="checkbox"
                className="size-4 accent-accent"
                data-testid="sensitivity-toggle"
                checked={sensitive}
                onChange={(e) => setSensitive(e.target.checked)}
              />
              {compact ? "Flag sensitive" : "Show data sensitivity"}
            </label>
          </div>
        </div>
      )}
      {directory ? (
        <ConnectionDirectory select={select} />
      ) : (
        <ArchitectureCanvas
          key={current ? "current" : "archive"}
          current={current}
          branch={branch}
          client={client}
          chooseClient={setClient}
          focus={focus}
          filter={filter}
          sensitivity={sensitive}
          january={january}
          proposed={proposed}
          inspect={select}
          reset={() => {
            setFocus("all");
            setFilter("");
          }}
        />
      )}
      {!full && (
        <p className="mt-2.5 text-xs leading-relaxed text-muted">
          {!current
            ? "November 20 archive · Earlier assumptions only. Switch to Dec 10 for current access."
            : directory
              ? "Status reflects the December 10 diagram. Test reads use simulated records."
              : proposed
                ? "Proposed internal service path · Existing permissions still apply. Select a role or department to inspect it."
                : branch
                  ? "Select a source to check its access. Choose Whole map to see every connection."
                  : "December 10, 2026 · Reported connections. All demo reads are simulated. Select any system for access and evidence."}
        </p>
      )}
    </>
  );

  return (
    <>
      <Dialog.Root open={full} onOpenChange={setFull}>
        {full ? (
          <Dialog.Portal>
            <Dialog.Content
              aria-describedby={undefined}
              className={cn(css.map, css.fullscreen)}
              style={{ animation: "none" }}
              onOpenAutoFocus={(e) => {
                e.preventDefault();
                toggle.current?.focus();
              }}
              onCloseAutoFocus={(e) => {
                e.preventDefault();
                toggle.current?.focus();
              }}
              onEscapeKeyDown={(e) => {
                if (selected) {
                  e.preventDefault();
                  select("");
                }
              }}
              onInteractOutside={(e) => e.preventDefault()}
            >
              {body}
            </Dialog.Content>
          </Dialog.Portal>
        ) : (
          <div className={cn(css.map, "mx-auto w-full max-w-[1660px] px-4 py-4 sm:px-6 xl:px-7")}>{body}</div>
        )}
      </Dialog.Root>
      {current ? (
        <ConnectionDetails
          key={selected}
          selected={selected}
          point={detail}
          select={select}
          follow={follow}
          preview={pilot}
        />
      ) : (
        <MapDetails item={detail} select={select} follow={follow} />
      )}
    </>
  );
}
