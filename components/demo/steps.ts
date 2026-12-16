// The five-minute guided story (handoff section 12).
export interface DemoStep {
  route: string;
  /** data-demo attribute of the element to highlight. */
  target: string;
  where: string;
  narration: string;
  action?: "open_top_exception" | "ask_underpriced" | "vp_payroll" | "january";
}
export const demoSteps: DemoStep[] = [
  {
    route: "/",
    target: "brief-card",
    where: "CEO Brief",
    narration: "Start with the decisions that need the owner. Open the overnight report for the work routed to department leads.",
  },
  {
    route: "/",
    target: "kpi-row",
    where: "CEO Brief",
    narration: "Each KPI uses the same calculation in the brief, the department workspace and chat.",
  },
  {
    route: "/?view=business",
    target: "business",
    where: "Business performance",
    narration:
      "Compare sales with operating contribution across 12 weeks. Open a customer to see which routes earn the margin and which carry the empty miles.",
  },
  {
    route: "/fleet?unit=4417",
    target: "fleet-tracking",
    where: "Fleet map",
    narration: "Follow unit 4417 from Detroit to Charlotte. Wall mode plays the dispatch briefing across the network.",
  },
  {
    route: "/",
    target: "exception-top",
    where: "CEO Brief",
    narration: "Trace the Detroit exception to the dispatch and mileage records behind it.",
    action: "open_top_exception",
  },
  {
    route: "/directors/operations?tab=deadhead",
    target: "ops-kpis",
    where: "Operations Director",
    narration:
      "A customer moved pickups to Friday. The return plan shows how two Thursday swaps could recover empty miles.",
  },
  {
    route: "/directors/operations?tab=workforce",
    target: "capacity",
    where: "Workforce 105",
    narration:
      "Try Auto-balance. It protects each donor hub and shows which trucks need an earlier shop release to cover Columbus.",
  },
  {
    route: "/ask",
    target: "ask-panel",
    where: "Ask the Brain",
    narration: "Six lanes beat the service target. See what matching market rates could earn.",
    action: "ask_underpriced",
  },
  {
    route: "/directors/pricing",
    target: "pricing",
    where: "Pricing & revenue",
    narration:
      "Move the volume slider. How much freight can we lose before a higher rate cuts revenue? Fleet lift compares the result to the owner’s goal.",
  },
  {
    route: "/directors/crossborder?load=L-20417",
    target: "manifest",
    where: "Cross-border",
    narration:
      "Compare dispatch, driver assignment and filing status. A complete draft still needs a person to review it.",
  },
  {
    route: "/approvals",
    target: "approvals-list",
    where: "Approvals",
    narration: "Inspect the proposed change and its evidence before you decide. Approvals stay in this simulation.",
  },
  {
    route: "/ask",
    target: "ask-panel",
    where: "VP Operations",
    narration: "Switch to VP Operations. The payroll request stops at the permission check.",
    action: "vp_payroll",
  },
  {
    route: "/systems",
    target: "system-map",
    where: "System Map",
    narration:
      "Expand Architecture to trace connections. The January view separates expected upgrades from requests.",
    action: "january",
  },
  {
    route: "/settings",
    target: "missing-data",
    where: "Settings · Data maintenance",
    narration: "Three questions need better data or a new source. Take them to the weekly meeting.",
  },
  {
    route: "/review#requests",
    target: "agenda",
    where: "Weekly review",
    narration:
      "Give missing information an owner and a due date. Download a meeting brief with decisions, performance and next steps.",
  },
];
