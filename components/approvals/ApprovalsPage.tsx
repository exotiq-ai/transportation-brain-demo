"use client";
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
    <Page
      title="Approvals"
      sub={
        role === "ceo"
          ? "Review proposed changes. Decisions are logged here and nothing is sent."
          : "Operations requests only. Decisions stay in this simulation."
      }
    >
      <SectionTitle title={`Pending (${pending.length})`} />
      {!ready ? (
        <Skeleton className="h-72" />
      ) : pending.length ? (
        <ul data-demo="approvals-list" data-testid="approvals-pending" className="mb-8 space-y-3">
          {pending.map((a) => (
            <ApprovalCard key={a.id} a={a} />
          ))}
        </ul>
      ) : (
        <Card data-demo="approvals-list" className="mb-8 p-5 text-sm text-muted">
          All caught up. You’ve reviewed every request.
        </Card>
      )}
      {decided.length > 0 && (
        <>
          <SectionTitle title={`Reviewed (${decided.length})`} />
          <ul data-testid="approvals-decided" className="space-y-3">
            {decided.map((a) => (
              <ApprovalCard key={a.id} a={a} />
            ))}
          </ul>
        </>
      )}
    </Page>
  );
}
