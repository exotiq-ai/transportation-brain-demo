// Start-up and reset. Both rebuild the same seeded state, so a reset is a clean slate.
import { runOvernight } from "@/lib/agents/overnight";
import { resetTraces } from "@/lib/agents/run";
import { resetClock } from "@/lib/clock";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useAuditStore } from "@/lib/store/audit";
import { useSession } from "@/lib/store/session";
import { resetRegistry } from "@/lib/tools/registry";

let booting: Promise<void> | null = null;

async function seed() {
  useAuditStore.getState().reset();
  useApprovalsStore.getState().reset();
  resetRegistry();
  resetTraces();
  resetClock();
  useSession.getState().setBrain(await runOvernight());
}

/** Idempotent. Safe to call from every page. */
export function bootstrap(): Promise<void> {
  if (!booting) booting = seed();
  return booting;
}

/** Restores seeded approvals, clears session audit events, returns to the CEO role. */
export async function resetDemo(): Promise<void> {
  useSession.getState().hardReset();
  booting = seed();
  await booting;
}
