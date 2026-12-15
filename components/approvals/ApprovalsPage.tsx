"use client";
import { ShieldCheck } from "lucide-react";
import { ApprovalCard } from "@/components/approvals/ApprovalCard";
import { Page } from "@/components/layout/AppShell";
import { Card, SectionTitle, Skeleton } from "@/components/ui";
import { visibleTo } from "@/lib/permissions";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useSession } from "@/lib/store/session";

export function ApprovalsPage() {
  const role = useSession((s) => s.role);
  const ready = useSession((s) => s.brain.ready);
  const all = useApprovalsStore((s) => s.approvals);
  const mine = visibleTo(role, all);
  const pending = mine.filter((a) => a.status === "pending");
  const decided = mine.filter((a) => a.status !== "pending");
  return (
    <Page title="Approvals" sub={role === "ceo" ? "Every write action an agent wants to take waits here for a person." : "Requests from Operations agents. Other directors' requests are not part of this view."}>
      <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-line bg-panel p-3.5 text-sm text-ink-2">
        <ShieldCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        <p><strong className="text-ink">Nothing here ever runs.</strong> Agents can read. When one wants to change something, the gateway turns the request into an item on this list. Approving records your decision in the audit log. In this prototype nothing is sent anywhere.</p>
      </div>
      <SectionTitle title={`Waiting for a decision (${pending.length})`} />
      {!ready ? <Skeleton className="h-72" /> : pending.length ? <ul data-demo="approvals-list" data-testid="approvals-pending" className="mb-8 space-y-3">{pending.map((a) => <ApprovalCard key={a.id} a={a} />)}</ul>
        : <Card data-demo="approvals-list" className="mb-8 p-5 text-sm text-muted">Nothing is waiting. Use Reset demo to restore the seeded requests.</Card>}
      {decided.length > 0 && (<><SectionTitle title={`Decided this session (${decided.length})`} /><ul data-testid="approvals-decided" className="space-y-3">{decided.map((a) => <ApprovalCard key={a.id} a={a} />)}</ul></>)}
    </Page>
  );
}
