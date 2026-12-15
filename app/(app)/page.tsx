import { Suspense } from "react";
import { BriefPage } from "@/components/brief/BriefPage";

export default function Home() {
  return <Suspense><BriefPage /></Suspense>;
}
