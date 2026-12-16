"use client";

import { Expand, X } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import { assetPhoto } from "@/lib/assetPhotos";
import type { FleetUnit } from "@/lib/kpi/fleet";
import { cn } from "@/lib/utils";
import styles from "./AssetReference.module.css";

type Props = {
  unit: FleetUnit;
  view: "inspector" | "map" | "wall";
  onPreview?: (open: boolean) => void;
};

// Embedded references work in both the hosted and standalone demo.
function Photograph({ photo }: { photo: ReturnType<typeof assetPhoto> }) {
  return (
    <span
      role="img"
      aria-label={photo.alt}
      className={styles.photo}
      style={{ backgroundImage: `url("${photo.src}")` }}
    />
  );
}

export const AssetReference = memo(function AssetReference({ unit, view, onPreview }: Props) {
  const photo = assetPhoto(unit.unit);
  const dialog = useRef<HTMLDialogElement>(null);
  const [expanded, setExpanded] = useState(false);
  const title = "Unit #" + unit.unit;
  useEffect(() => {
    if (expanded && !dialog.current?.open) dialog.current?.showModal();
  }, [expanded]);

  return (
    <>
      <button
        type="button"
        className={cn(styles.card, styles[view])}
        data-testid={"asset-photo-" + view}
        aria-label={"Expand illustrative photo of " + title + ", " + photo.description}
        aria-haspopup="dialog"
        onClick={() => {
          setExpanded(true);
          onPreview?.(true);
        }}
      >
        <span className={styles.frame}>
          <Photograph photo={photo} />
          <span className={styles.expand}>
            <Expand size={14} aria-hidden />
          </span>
        </span>
        <span className={styles.info}>
          <span className={styles.id}>{title}</span>
          <span className={styles.description}>{photo.description}</span>
          <span className={styles.note}>Illustrative photo</span>
        </span>
      </button>
      {expanded && (
        <dialog
          ref={dialog}
          className={styles.viewer}
          aria-label={title + " reference photo"}
          data-testid="asset-viewer"
          onClick={(event) => {
            if (event.target === event.currentTarget) event.currentTarget.close();
          }}
          onKeyDown={(event) => event.stopPropagation()}
          onCancel={(event) => event.stopPropagation()}
          onClose={(event) => {
            event.stopPropagation();
            setExpanded(false);
            onPreview?.(false);
          }}
        >
          <figure>
            <div className={styles.viewerHead}>
              <div>
                <div className={styles.viewerId}>{title}</div>
                <div className={styles.viewerTraits}>{photo.description}</div>
              </div>
              <button type="button" aria-label="Close photo" onClick={() => dialog.current?.close()}>
                <X size={20} />
              </button>
            </div>
            <Photograph photo={photo} />
            <figcaption>
              <span>{unit.hub} base{unit.load && " · " + unit.load.id}</span>
              <span>Illustrative photo for the simulated fleet</span>
            </figcaption>
          </figure>
        </dialog>
      )}
    </>
  );
});
