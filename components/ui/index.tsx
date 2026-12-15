"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "outline" | "ghost" | "danger" | "good";
  size?: "sm" | "md";
};
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "outline", size = "md", ...p }, ref) => (
    <button
      ref={ref}
      type="button"
      {...p}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-lg max-md:min-h-10 max-md:rounded-[10px] font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "h-7 px-2.5 text-xs" : "h-9 px-3.5 text-sm",
        variant === "primary" && "bg-accent text-accent-ink hover:opacity-90",
        variant === "outline" && "border border-line-strong bg-panel text-ink hover:bg-panel-2",
        variant === "ghost" && "text-ink-2 hover:bg-panel-2",
        variant === "danger" && "border border-bad/40 bg-panel text-bad hover:bg-bad-soft",
        variant === "good" && "bg-good text-white hover:opacity-90 dark:text-slate-900",
        className,
      )}
    />
  ),
);
Button.displayName = "Button";

export function Card({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div {...p} className={cn("rounded-xl border border-line bg-panel", className)} />;
}
export function SectionTitle({
  title,
  sub,
  right,
  id,
}: {
  title: string;
  sub?: string;
  right?: React.ReactNode;
  id?: string;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
      <div>
        <h2 id={id} className="text-base font-semibold text-ink">
          {title}
        </h2>
        {sub && <p className="text-xs text-muted">{sub}</p>}
      </div>
      {right}
    </div>
  );
}
export const Skeleton = ({ className }: { className?: string }) => (
  <div aria-hidden className={cn("skeleton", className)} />
);
export function Tag({ className, ...p }: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      {...p}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-line bg-panel-2 px-2 py-0.5 text-[11px] font-medium text-ink-2",
        className,
      )}
    />
  );
}

export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  width = "max-w-xl",
  testId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  width?: string;
  testId?: string;
}) {
  const panel = React.useRef<HTMLDivElement>(null);
  const start = React.useRef<number | null>(null);
  function release(e: React.PointerEvent) {
    if (start.current === null || !panel.current) return;
    const drag = e.clientY - start.current;
    start.current = null;
    panel.current.style.removeProperty("transform");
    if (drag > 76 && e.type !== "pointercancel") onOpenChange(false);
  }
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-scrim fixed inset-0 z-50 bg-slate-950/35" />
        <Dialog.Content
          ref={panel}
          data-testid={testId}
          aria-describedby={undefined}
          onInteractOutside={(e) => {
            if ((e.target as HTMLElement | null)?.closest?.('[data-demo-panel],[data-sonner-toaster],[role="dialog"]'))
              e.preventDefault();
          }}
          className={cn(
            "app-sheet fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-line bg-panel shadow-2xl focus:outline-none",
            width,
          )}
        >
          <div
            aria-hidden="true"
            className="flex h-6 shrink-0 touch-none items-center justify-center lg:hidden"
            onPointerDown={(e) => {
              start.current = e.clientY;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (start.current !== null && panel.current)
                panel.current.style.transform = "translateY(" + Math.max(0, e.clientY - start.current) + "px)";
            }}
            onPointerUp={release}
            onPointerCancel={release}
          >
            <div className="h-1 w-10 rounded-full bg-line-strong" />
          </div>
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-4 pt-0 pb-3 lg:px-5 lg:py-4">
            <div className="min-w-0">
              <Dialog.Title className="text-lg leading-tight font-semibold tracking-tight text-ink max-lg:mt-1 lg:text-base">
                {title}
              </Dialog.Title>
              {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
            </div>
            <Dialog.Close asChild>
              <button
                aria-label="Close"
                className="grid shrink-0 place-items-center rounded-full p-1.5 text-muted hover:bg-panel-2 hover:text-ink max-lg:-mt-1 max-lg:size-10 max-lg:bg-panel-2"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function SegTabs<T extends string>({
  value,
  onChange,
  tabs,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  tabs: { id: T; label: string }[];
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex rounded-lg border border-line bg-panel-2 p-0.5">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          type="button"
          aria-selected={value === t.id}
          data-testid={`tab-${t.id}`}
          onClick={() => onChange(t.id)}
          className={cn(
            "rounded-md px-3 py-1.5 text-sm font-medium max-md:min-h-10",
            value === t.id ? "bg-panel text-ink shadow-sm" : "text-muted hover:text-ink",
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
