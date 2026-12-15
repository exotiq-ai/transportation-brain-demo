import { FlaskConical } from "lucide-react";
import { t } from "@/lib/i18n/en";
import { cn } from "@/lib/utils";

export function SimulatedBanner({ inline = false }: { inline?: boolean }) {
  return (
    <div
      role="note"
      data-testid="simulated-banner"
      className={cn(
        "flex shrink-0 items-center justify-center gap-1.5 font-medium",
        inline ? "text-[11px] text-muted" : "h-7 bg-sim text-xs text-white dark:text-slate-900",
      )}
    >
      {!inline&&<FlaskConical aria-hidden className="size-3.5 shrink-0" />}
      <span className={inline ? "hidden xl:inline" : ""}>{t.banner}</span>
      {inline && <span className="text-[11px] xl:hidden">Simulated<span className="hidden sm:inline"> data</span></span>}
    </div>
  );
}
