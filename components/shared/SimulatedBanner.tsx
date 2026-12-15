import { FlaskConical } from "lucide-react";
import { t } from "@/lib/i18n/en";

export function SimulatedBanner() {
  return (
    <div role="note" data-testid="simulated-banner" className="flex h-7 shrink-0 items-center justify-center gap-2 bg-sim text-xs font-semibold tracking-wide text-white dark:text-slate-900">
      <FlaskConical aria-hidden className="h-3.5 w-3.5" />
      {t.banner}
    </div>
  );
}
