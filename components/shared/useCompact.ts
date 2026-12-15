"use client";

import { useCallback, useSyncExternalStore } from "react";

const serverSnapshot = () => false;

/** Browser-only breakpoint for controls whose interactions change with available space. */
export function useCompact(query = "(max-width: 767px)") {
  const subscribe = useCallback(
    (notify: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, serverSnapshot);
}
