"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { ImageIcon, Minus, Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui";

// Only the explicitly built offline file can supply the private reference image.
// Never include an address, account name or the original file in the hosted bundle.
export function OriginalMap({ current }: { current: boolean }) {
  const [image, setImage] = useState("");
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    const value = document.getElementById(current ? "map-december" : "map-november")?.textContent;
    setImage(value ? "data:image/png;base64," + value : "");
  }, [current]);
  if (!image) return null;
  return (
    <Dialog.Root onOpenChange={() => setZoom(1)}>
      <Dialog.Trigger asChild>
        <Button aria-label="View original diagram" title="View original diagram" variant="outline">
          <ImageIcon size={16} />
          <span className="hidden xl:inline">Original</span>
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Content aria-describedby={undefined} className="fixed inset-0 z-[80] flex flex-col bg-bg p-2 sm:p-4">
          <div className="flex items-center gap-1 pb-2">
            <Dialog.Title className="mr-auto text-sm font-semibold sm:text-lg">
              Original · {current ? "Dec 10" : "Nov 20"}, 2026
            </Dialog.Title>
            <Button aria-label="Shrink drawing" disabled={zoom <= 1} onClick={() => setZoom((z) => z - 0.5)}>
              <Minus size={16} />
            </Button>
            <Button aria-label="Fit drawing" onClick={() => setZoom(1)}>
              {zoom * 100}%
            </Button>
            <Button aria-label="Enlarge drawing" disabled={zoom >= 5} onClick={() => setZoom((z) => z + 0.5)}>
              <Plus size={16} />
            </Button>
            <Dialog.Close asChild>
              <Button aria-label="Close drawing">
                <X size={17} />
              </Button>
            </Dialog.Close>
          </div>
          <div
            className="min-h-0 flex-1 overflow-auto rounded-xl bg-white"
            onDoubleClick={() => setZoom((z) => (z > 1 ? 1 : 2))}
          >
            <div
              role="img"
              aria-label="Original connection diagram"
              style={{
                width: zoom * 100 + "%",
                height: zoom === 1 ? "100%" : "auto",
                aspectRatio: current ? "2376/1702" : "1586/1008",
                backgroundImage: "url(" + image + ")",
                backgroundSize: "contain",
                backgroundPosition: "center",
                backgroundRepeat: "no-repeat",
              }}
            />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
