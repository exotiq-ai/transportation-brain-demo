import { SimulatedBanner } from "@/components/shared/SimulatedBanner";
import { config } from "@/lib/config";
import { enter } from "./actions";

export default async function GatePage({ searchParams }: { searchParams: Promise<{ wrong?: string; unset?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <SimulatedBanner />
      <main className="flex flex-1 items-center justify-center p-4 sm:p-6">
        <form action={enter} className="w-full max-w-sm rounded-xl border border-line bg-panel p-5 sm:p-6 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted">{config.company.name}</div>
          <h1 className="mt-1 text-xl font-semibold">TruckingOS</h1>
          <p className="mt-2 text-sm text-muted">A clickable prototype. Enter the passcode you were given.</p>
          {sp.unset ? (
            <p role="alert" className="mt-4 rounded-md bg-warn-soft p-3 text-sm text-warn">This deployment has no passcode set. Set the DEMO_PASSCODE environment variable and redeploy.</p>
          ) : (
            <>
              <label htmlFor="passcode" className="mt-5 block text-sm font-medium">Passcode</label>
              <input id="passcode" name="passcode" type="password" autoFocus autoComplete="off" required
                className="mt-1 min-h-11 w-full rounded-md border border-line-strong bg-panel px-3 py-2 text-sm" />
              {sp.wrong && <p role="alert" className="mt-2 text-sm text-bad">That passcode is not right. Try again.</p>}
              <button type="submit" className="mt-4 min-h-11 w-full rounded-md bg-accent px-3 py-2 text-sm font-semibold text-accent-ink">Open the prototype</button>
            </>
          )}
          <p className="mt-4 text-xs text-muted">This gate is a courtesy for a simulated demo. It is not a security control.</p>
        </form>
      </main>
    </div>
  );
}
