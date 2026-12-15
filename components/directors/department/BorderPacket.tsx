import { ChevronDown, CircleAlert, CircleCheck } from "lucide-react";
import { SimTag } from "@/components/shared/bits";
import { config } from "@/lib/config";
import { cn } from "@/lib/utils";
import type { borderDesk } from "@/lib/departmentSelectors";

type Manifest = Awaited<ReturnType<typeof borderDesk>>["view"][number];

function gatewayName(name: string, partner?: string) {
  if (!partner || (name !== partner && name.toLowerCase().includes(partner.toLowerCase()))) return name;
  return `${name} ↔ ${partner}`;
}

// Reproducible examples for the dock desk only. The tool trace and approval gate
// use the actual simulated manifest, load and vehicle returned by borderDesk.
function packetFor(load: Manifest, country: "MX" | "CA") {
  const ref = load.loadId.replace(/^L-/, "");
  const sequence = Number(ref);
  const mexico = country === "MX";
  const crossDock = mexico && sequence % 3 === 2;
  const missingCopy = sequence % 7 === 0;
  const awaitingDock = !missingCopy && crossDock && sequence % 5 === 0;
  const trailer = `T-${ref}`;
  const door = String(1 + (sequence % 12)).padStart(2, "0");
  const document = mexico ? "Carta Porte" : "Receiving appointment";
  const reference = mexico ? `CP-${ref}` : `RCV-${ref}`;
  const action = missingCopy
    ? mexico
      ? "Ask the Mexico desk for a copy of the Carta Porte and compare the unit with dispatch."
      : "Ask customer service to confirm the receiving window with the Canadian consignee."
    : awaitingDock
      ? "Confirm the transfer door with the warehouse team before the trailer arrives."
      : undefined;
  return {
    mode: crossDock ? "Bonded cross-dock" : "Through trailer",
    document,
    issue: missingCopy ? (mexico ? "Carta Porte due" : "Booking due") : awaitingDock ? "Door pending" : undefined,
    action,
    checks: [
      { label: document, value: missingCopy ? "Awaiting copy" : reference, pending: missingCopy },
      { label: "Packing list", value: `PL-${ref}` },
      crossDock
        ? {
            label: `Inbound ${trailer}`,
            value: awaitingDock ? "Door pending" : `Door ${door} · ${14 + (sequence % 12)} pallets`,
            pending: awaitingDock,
          }
        : { label: `Trailer ${trailer}`, value: `Seal S-${ref}` },
    ],
  };
}

export function describeLoad(row: Manifest) {
  const gateway = config.crossings.find((c) => c.name === row.crossing);
  return {
    ...row,
    gatewayId: gateway?.id,
    country: gateway?.country,
    pair: gatewayName(row.crossing, gateway?.partner),
    packet: gateway?.country ? packetFor(row, gateway.country) : undefined,
  };
}

export function DockPacket({ packet }: { packet: ReturnType<typeof packetFor> }) {
  return (
    <details className="group rounded-xl border border-line" open={!!packet.action}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-sm font-semibold">{packet.document}</span>
          <span className={cn("mt-0.5 block text-xs text-muted", packet.action && "font-medium text-warn")}>
            {packet.mode} · {packet.action ? "Check needed" : "3 of 3 on file"}
          </span>
        </span>
        <SimTag className="ml-auto shrink-0" />
        <ChevronDown size={16} className="shrink-0 text-muted group-open:rotate-180" />
      </summary>
      <div className="space-y-2.5 border-t border-line p-3 text-[13px]">
        {packet.checks.map((c) => (
          <div key={c.label} className="flex items-center gap-2">
            {c.pending ? (
              <CircleAlert size={15} className="shrink-0 text-warn" />
            ) : (
              <CircleCheck size={15} className="shrink-0 text-muted" />
            )}
            <span className="text-ink-2">{c.label}</span>
            <span className={cn("ml-auto text-right font-medium", c.pending && "text-warn")}>{c.value}</span>
          </div>
        ))}
        {packet.action && <p className="text-warn">{packet.action}</p>}
        <p className="text-xs text-muted">Sample dock record only. BorderConnect tracks the eManifest separately.</p>
      </div>
    </details>
  );
}
