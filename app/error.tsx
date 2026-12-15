"use client";
import { SimulatedBanner } from "@/components/shared/SimulatedBanner";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SimulatedBanner />
      <main className="flex flex-1 items-center justify-center p-6">
        <div role="alert" data-testid="fatal-error" className="max-w-xl rounded-xl border border-bad/40 bg-panel p-6">
          <div className="text-xs font-semibold tracking-wide text-bad uppercase">{error.name === "NotImplementedError" ? "Live adapter missing" : "Something broke"}</div>
          <p className="mt-2 text-sm text-ink">{error.message}</p>
          <button type="button" onClick={reset} className="mt-4 rounded-md border border-line-strong px-3 py-1.5 text-sm font-medium">Try again</button>
        </div>
      </main>
    </div>
  );
}
