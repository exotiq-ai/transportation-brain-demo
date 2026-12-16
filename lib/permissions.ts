// What each role may see. Tool-level permission lives in the registry; this covers lists and pages.
import { config } from "@/lib/config";
import type { Approval } from "@/lib/types";
import type { Role } from "@/lib/tools/types";

export const canSeeDirector = (role: Role, slug: string) => config.directors.find((d) => d.slug === slug)?.visibleTo.includes(role) ?? false;
export const visibleTo = <T extends { directorSlug: string }>(role: Role, items: T[]) => items.filter((i) => canSeeDirector(role, i.directorSlug));
export const roleLabel = (role: Role) => config.roles[role].label;

// Viewing the whole queue and owning the next decision are different in the simulation.
export function forMyDecision(role: Role, a: Approval) {
  return a.status === "pending" && canSeeDirector(role, a.directorSlug) && (
    role === "vp_operations" || a.risk === "high" || (a.directorSlug !== "operations" && a.risk !== "low")
  );
}
