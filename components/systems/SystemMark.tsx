import { TicketCheck } from "lucide-react";
import { revisionMarks } from "./revisionMarks";
import { marks } from "./brandAssets";

/** Inline data URIs keep the map and shared source chips identical in the offline file. */
export function SystemMark({ id, size = 24, current = false }: { id: string; size?: number; current?: boolean }) {
  const mark =
    current && Object.hasOwn(revisionMarks, id) ? revisionMarks[id] : Object.hasOwn(marks, id) ? marks[id] : undefined;
  // Argus TPS has a name but no logo in the supplied diagram.
  if (!mark) return <TicketCheck data-mark={id} aria-hidden size={size} className="shrink-0 text-muted" />;
  return (
    <span
      data-mark={id}
      aria-hidden
      className="inline-block shrink-0 rounded-[4px] bg-white bg-contain bg-center bg-no-repeat"
      style={{
        backgroundImage: `url("${mark}")`,
        width: id === "PLAUD" ? size * 1.8 : size,
        height: size,
      }}
    />
  );
}
