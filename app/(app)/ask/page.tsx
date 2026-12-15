import { AskPanel } from "@/components/ask/AskPanel";
export default function Ask() {
  return (
    <div className="mx-auto flex h-full w-full max-w-4xl flex-col md:px-6 md:py-5">
      <h1 className="ask-title max-md:mx-4 max-md:mt-4 text-2xl md:text-xl font-semibold tracking-tight text-ink">
        Ask the Brain
      </h1>
      <p className="ask-title max-md:mx-4 max-md:mb-0 mt-0.5 mb-4 text-sm text-muted">
        Scripted answers with sources from the simulation.
      </p>
      <div className="min-h-0 flex-1 overflow-hidden md:rounded-xl md:border border-line md:bg-panel">
        <AskPanel />
      </div>
    </div>
  );
}
