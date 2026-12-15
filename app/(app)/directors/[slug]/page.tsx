import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DepartmentDesk } from "@/components/directors/DepartmentDesk";
import { PricingPage } from "@/components/directors/PricingPage";
import { OperationsPage } from "@/components/directors/OperationsPage";
import { config, directorBySlug } from "@/lib/config";

export function generateStaticParams() { return config.directors.map((d) => ({ slug: d.slug })); }

export default async function Director({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const director = directorBySlug(slug);
  if (!director) notFound();
  return <Suspense>{slug === "operations" ? <OperationsPage /> : slug === "pricing" ? <PricingPage /> : <DepartmentDesk key={slug} slug={slug} />}</Suspense>;
}
