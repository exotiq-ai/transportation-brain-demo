"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Expand, Shrink } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useCompact } from "@/components/shared/useCompact";
import { Button, SegTabs } from "@/components/ui";
import { type BadgeKind } from "@/lib/config";
import { useSession } from "@/lib/store/session";
import { cn } from "@/lib/utils";
import { architecture, clients, focusChoices, requests } from "./architecture";
import { ArchitectureCanvas } from "./ArchitectureCanvas";
import { MapDetails } from "./MapDetails";
import { MobileArchitecture } from "./MobileArchitecture";
import { SourceExplorer } from "./SourceExplorer";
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
  const stepView = phone && proposed && !full;
  const portrait = phone && view === "architecture";
  const focus = choice === "auto" ? (portrait ? "mcleod" : "all") : choice;
  const branch =
    portrait &&
    !["all", "sources", "usage", "fuel", "customs", "payroll"].includes(focus) &&
    !clients.some((c) => c.name === focus);
  const noClient = branch && (requests.includes(focus) || ["requested", "onprem_sql", "sync", "hr"].includes(focus));
  const { nodes } = useMemo(() => architecture(proposed), [proposed]);
  const detail = nodes.find((n) => n.id === selected);
  const toggle = useRef<HTMLButtonElement>(null);
  const clear = () => {
    setFocus("auto");
    setFilter("");
  };
  const change = (newView: MapView) => {
    clear();
    select("");
    setView(newView);
  };
  const follow = (id: string) => {
    select("");
    setFilter("");
    if (directory) setView("architecture");
    if (stepView) setFull(true);
    if (phone && clients.some((c) => c.name === id)) {
      setClient(id);
      setFocus("auto");
    } else setFocus(id);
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
      <div className={css.toolbar}>
        <SegTabs
          label="When"
          value={january ? "after" : "today"}
          onChange={(v) => setJanuary(v === "after")}
          tabs={[
            { id: "today", label: "Today" },
            { id: "after", label: compact ? "After January" : "After January upgrades" },
          ]}
        />
        <div className={css.filters}>
          {!directory && !stepView && (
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
                .filter((b) => b !== "Proposed" || (proposed && !stepView))
                .map((b) => (
                  <option key={b}>{b}</option>
                ))}
            </select>
          )}
          <label
            className={cn(
              "flex min-h-9 items-center gap-2 text-[13px] text-ink-2 max-md:min-h-11",
              !directory && !stepView && "max-md:hidden",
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
      {directory ? (
        <SourceExplorer compact={compact} select={select} filter={filter} sensitive={sensitive} />
      ) : stepView ? (
        <MobileArchitecture filter={filter} sensitivity={sensitive} select={select} />
      ) : (
        <ArchitectureCanvas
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
          {january
            ? "Green outlines mark possible upgrades. The underlying sample records stay the same."
            : proposed
              ? "The proposed data layer and gateway share KPI definitions, enforce roles and log requests."
              : directory
                ? "The source labels reflect the supplied diagram. Every sample read runs against simulated data."
                : noClient
                  ? "Choose a card to review its access and purpose."
                  : branch
                    ? "Choose a source and a desktop client to trace the connection. Select Whole map for the complete diagram."
                    : "Four desktop clients share one MCP server. Choose a client to see its tools, or open Proposed OS to see roles and approvals."}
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
      <MapDetails item={detail} select={select} follow={follow} />
    </>
  );
}
