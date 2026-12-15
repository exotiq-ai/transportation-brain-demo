import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PreviewDirectorPage } from "@/components/directors/DirectorsPage";
import { OperationsPage } from "@/components/directors/OperationsPage";
import { config, directorBySlug } from "@/lib/config";

export function generateStaticParams() { return config.directors.map((d) => ({ slug: d.slug })); }

export default async function Director({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const director = directorBySlug(slug);
  if (!director) notFound();
  if (director.state === "built") return <Suspense><OperationsPage /></Suspense>;
  return <PreviewDirectorPage director={director} />;
}
