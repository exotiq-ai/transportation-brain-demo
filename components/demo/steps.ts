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
  { route: "/", target: "brief-card", where: "CEO Brief", narration: "This is what you open at 6 a.m. Nobody built this report." },
  { route: "/", target: "kpi-row", where: "CEO Brief", narration: "Your numbers, against your targets." },
  { route: "/", target: "exception-top", where: "CEO Brief", narration: "It found the problem, and it shows its work. Every step on the right is a system it called.", action: "open_top_exception" },
  { route: "/directors/operations?tab=deadhead", target: "ops-kpis", where: "Operations Director", narration: "This is what your VP sees. Same number, more depth." },
  { route: "/ask", target: "ask-panel", where: "Ask the Brain", narration: "Your premium pricing goal, lane by lane.", action: "ask_underpriced" },
  { route: "/approvals", target: "approvals-list", where: "Approvals", narration: "It recommends. A person decides. Nothing is sent without you." },
  { route: "/ask", target: "ask-panel", where: "Ask the Brain, as VP Operations", narration: "The same brain answers differently depending on who asks. Here the VP asks for payroll.", action: "vp_payroll" },
  { route: "/systems", target: "system-map", where: "System Map", narration: "What is connected today, what opens in January, and the two layers we would add.", action: "january" },
  { route: "/", target: "missing-data", where: "CEO Brief", narration: "It tells you what it does not know." },
];
