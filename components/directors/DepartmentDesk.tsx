"use client";

import { RoleNotAllowed } from "@/components/layout/AppShell";
import { directorBySlug } from "@/lib/config";
import { canSeeDirector } from "@/lib/permissions";
import { useSession } from "@/lib/store/session";
import { Border } from "./department/Border";
import { Finance } from "./department/Finance";
import { Maintenance } from "./department/Maintenance";
import { Safety } from "./department/Safety";

export function DepartmentDesk({ slug }: { slug: string }) {
  const role = useSession(s => s.role);
  const epoch = useSession(s => s.epoch);
  const department = directorBySlug(slug);
  if (!department || !canSeeDirector(role, slug)) return <RoleNotAllowed what={department?.name ?? "Director"} />;
  const Desk = { finance: Finance, maintenance: Maintenance, safety: Safety, crossborder: Border }[slug];
  return Desk ? <Desk key={epoch} director={department} /> : null;
}
