"use client";

import { useEffect } from "react";

// iOS keeps the layout viewport tall when its keyboard opens. Use the visible
// viewport for the composer and sheets, without interfering with pinch zoom.
export function usePhoneViewport() {
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    const mobile = window.matchMedia("(max-width: 1023px)");
    function update() {
      const typing = mobile.matches && !!viewport && viewport.scale === 1 && window.innerHeight - viewport.height > 115;
      root.toggleAttribute("data-keyboard", typing);
      if (typing) {
        root.style.setProperty("--keyboard-height", viewport.height + "px");
        root.style.setProperty("--keyboard-top", viewport.offsetTop + "px");
      } else {
        root.style.removeProperty("--keyboard-height");
        root.style.removeProperty("--keyboard-top");
      }
    }
    update();
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    mobile.addEventListener("change", update);
    return () => {
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      mobile.removeEventListener("change", update);
      root.removeAttribute("data-keyboard");
      root.style.removeProperty("--keyboard-height");
      root.style.removeProperty("--keyboard-top");
    };
  }, []);
}
