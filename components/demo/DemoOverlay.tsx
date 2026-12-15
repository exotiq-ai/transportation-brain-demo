"use client";
import { ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { demoSteps } from "@/components/demo/steps";
import { Button } from "@/components/ui";
import { askBrain, isAsking, switchRole } from "@/lib/actions";
import { t } from "@/lib/i18n/en";
import { useSession } from "@/lib/store/session";

export function DemoOverlay() {
  const panel = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const step = useSession((s) => s.demoStep);
  const ready = useSession((s) => s.brain.ready);
  const router = useRouter();
  const pathname = usePathname();
  const def = step === null ? null : demoSteps[step];
  const onRoute = def ? pathname === def.route.split(/[?#]/)[0] : false;

  const active = step !== null;
  // Reserve the actual height so text zoom and the home indicator do not cover content.
  useEffect(() => {
    const dock = panel.current;
    if (!active || !dock) return;
    const root = document.documentElement;
    const measure = () => root.style.setProperty("--demo-height", dock.offsetHeight + "px");
    const observer = new ResizeObserver(measure);
    observer.observe(dock);
    measure();
    return () => {
      observer.disconnect();
      root.style.removeProperty("--demo-height");
    };
  }, [active]);

  // Navigate and run the step's action.
  useEffect(() => {
    if (!def || !ready) return;
    const s = useSession.getState();
    s.openTrace(null);
    s.setAskOpen(false);
    switchRole(def.action === "vp_payroll" ? "vp_operations" : "ceo");
    s.setJanuary(def.action === "january");
    if (location.pathname + location.search + location.hash !== def.route) {
      router.push(def.route, { scroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, ready]);

  useEffect(() => {
    if (!def || !ready || !onRoute) return;
    const s = useSession.getState();
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (def.action === "open_top_exception") {
      const top = s.brain.exceptions[0];
      if (top) timers.push(setTimeout(() => useSession.getState().openTrace(top.traceId), 900));
    }
    // Wait for any answer still streaming, so a fast presenter never loses a question.
    const askWhenFree = (q: string, tries = 0) => {
      if (!isAsking()) void askBrain(q);
      else if (tries < 60) timers.push(setTimeout(() => askWhenFree(q, tries + 1), 250));
    };
    if (def.action === "ask_underpriced")
      timers.push(setTimeout(() => askWhenFree("Which lanes are underpriced?"), 500));
    if (def.action === "vp_payroll") timers.push(setTimeout(() => askWhenFree("Show me driver payroll"), 500));
    // Highlight the target once it is on the page.
    let el: Element | null = null;
    let tries = 0;
    const find = () => {
      el = document.querySelector(`[data-demo="${def.target}"]`);
      if (el) {
        el.classList.add("demo-focus");
        const mainHeight = document.getElementById("main")?.clientHeight ?? window.innerHeight;
        const tall = window.innerWidth < 1024 && el.clientHeight > mainHeight * 0.8;
        el.scrollIntoView({
          block: tall ? "start" : "center",
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        });
      } else if (tries++ < 40) timers.push(setTimeout(find, 150));
    };
    timers.push(setTimeout(find, 110));
    return () => {
      timers.forEach(clearTimeout);
      el?.classList.remove("demo-focus");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, ready, onRoute]);

  if (step === null || !def) return null;
  const set = useSession.getState().setDemoStep;
  const end = () => {
    setCollapsed(false);
    const s = useSession.getState();
    s.openTrace(null);
    s.setJanuary(false);
    switchRole("ceo");
    set(null);
    router.push("/");
  };
  const last = step === demoSteps.length - 1;
  return (
    <div
      ref={panel}
      data-demo-panel
      data-collapsed={collapsed || undefined}
      data-testid="demo-panel"
      style={{ pointerEvents: "auto" }}
      role="region"
      aria-label="Guided demo"
      className={cn(
        "fixed bottom-4 left-1/2 z-[70] w-[min(520px,calc(100vw-2rem))] -translate-x-1/2 rounded-xl border border-accent bg-panel p-3.5 shadow-2xl",
        (def.action === "open_top_exception" || def.target === "manifest") && "lg:left-5 lg:w-[390px] lg:translate-x-0",
      )}
    >
      <div className="demo-caption flex items-center justify-between gap-3">
        <div className="text-[11px] font-semibold tracking-wide text-accent uppercase">
          <span className="max-lg:hidden">Guided demo · Step </span>
          <span data-testid="demo-step">{step + 1}</span> of {demoSteps.length}
          <span className="max-lg:hidden"> · {def.where}</span>
        </div>
        <button
          type="button"
          aria-expanded={!collapsed}
          aria-controls="tour-text"
          onClick={() => setCollapsed(!collapsed)}
          className="flex items-center gap-1 min-w-0 flex-1 h-11 lg:hidden text-[13px] font-semibold text-ink"
        >
          <span className="truncate">{def.where}</span>
          <ChevronDown
            aria-hidden
            className={cn("size-4 shrink-0 text-muted transition-transform", collapsed && "rotate-180")}
          />
        </button>
        <button
          type="button"
          onClick={end}
          aria-label={t.demo.end}
          className="rounded p-1 max-lg:size-11 max-lg:grid max-lg:place-items-center text-muted hover:bg-panel-2 hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <p
        id="tour-text"
        aria-live="polite"
        data-testid="demo-narration"
        className="mt-1.5 text-[15px] leading-snug font-medium text-ink"
      >
        {def.narration}
      </p>
      <div className="demo-controls mt-3 flex items-center justify-between gap-2">
        <div className="flex flex-1 gap-1 pr-4 sm:pr-6" aria-hidden>
          {demoSteps.map((_, i) => (
            <span
              key={i}
              className={`h-1 flex-1 rounded-full transition-colors ${i <= step ? "bg-accent" : "bg-line"}`}
            />
          ))}
        </div>
        <div className="flex gap-2">
          <Button size="sm" disabled={step === 0} onClick={() => set(step - 1)}>
            <ChevronLeft aria-hidden className="h-3.5 w-3.5" />
            {t.demo.back}
          </Button>
          {last ? (
            <Button size="sm" variant="primary" data-testid="demo-next" onClick={end}>
              {t.demo.end}
            </Button>
          ) : (
            <Button size="sm" variant="primary" data-testid="demo-next" onClick={() => set(step + 1)}>
              {t.demo.next}
              <ChevronRight aria-hidden className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
