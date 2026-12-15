import { AskPanel } from "@/components/ask/AskPanel";
export default function Ask() {
  return (
    <div className="mx-auto flex h-full w-full max-w-4xl flex-col px-6 py-5">
      <h1 className="text-xl font-semibold tracking-tight text-ink">Ask the Brain</h1>
      <p className="mt-0.5 mb-4 text-sm text-muted">Scripted answers built from simulated data. Every answer shows the systems it called.</p>
      <div className="min-h-0 flex-1 overflow-hidden rounded-xl border border-line bg-panel"><AskPanel /></div>
    </div>
  );
}
