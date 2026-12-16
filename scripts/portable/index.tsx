import { useEffect } from "react";
import { createRoot } from "react-dom/client";
import { useAddress } from "./navigation";
import Layout from "@/app/(app)/layout";
import Settings from "@/app/(app)/settings/page";
import Home from "@/app/(app)/page";
import Fleet from "@/app/(app)/fleet/page";
import Ask from "@/app/(app)/ask/page";
import Approvals from "@/app/(app)/approvals/page";
import Directors from "@/app/(app)/directors/page";
import Review from "@/app/(app)/review/page";
import Audit from "@/app/(app)/audit/page";
import Systems from "@/app/(app)/systems/page";
import Debug from "@/app/(app)/debug/page";
import { OperationsPage } from "@/components/directors/OperationsPage";
import { PricingPage } from "@/components/directors/PricingPage";
import { DepartmentDesk } from "@/components/directors/DepartmentDesk";

const screens = new Map([
  ["/", Home],
  ["/fleet", Fleet],
  ["/ask", Ask],
  ["/approvals", Approvals],
  ["/directors", Directors],
  ["/review", Review],
  ["/audit", Audit],
  ["/systems", Systems],
  ["/settings", Settings],
  ["/debug", Debug],
  ["/directors/operations", OperationsPage],
  ["/directors/pricing", PricingPage],
]);

function Demo() {
  const address = useAddress();
  const Screen = screens.get(address.pathname);
  const slug = address.pathname.split("/")[2];
  useEffect(() => {
    const anchor = address.hash.slice(1);
    if (!anchor) return;
    // Wait for the selector to finish loading before jumping to an anchored card.
    let attempts = 0;
    let frame = 0;
    const scroll = () => {
      const node = document.getElementById(anchor);
      if (node) node.scrollIntoView({ block: "start" });
      else if (++attempts < 60) frame = requestAnimationFrame(scroll);
    };
    frame = requestAnimationFrame(scroll);
    return () => cancelAnimationFrame(frame);
  }, [address]);
  useEffect(() => {
    document.getElementById("main")?.scrollTo(0, 0);
  }, [address.pathname]);
  return <Layout>{Screen ? <Screen /> : slug ? <DepartmentDesk key={slug} slug={slug} /> : <Home />}</Layout>;
}

createRoot(document.getElementById("app")!).render(<Demo />);
