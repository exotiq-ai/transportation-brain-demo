// What each role may see. Tool-level permission lives in the registry; this covers lists and pages.
import { config } from "@/lib/config";
import type { Role } from "@/lib/tools/types";

export const canSeeDirector = (role: Role, slug: string) => config.directors.find((d) => d.slug === slug)?.visibleTo.includes(role) ?? false;
export const visibleTo = <T extends { directorSlug: string }>(role: Role, items: T[]) => items.filter((i) => canSeeDirector(role, i.directorSlug));
export const roleLabel = (role: Role) => config.roles[role].label;
