// All navigation and CEO Brief copy lives here so a Spanish dictionary (es.ts) can be added later.
export const en = {
  banner: "Prototype. All data is simulated.",
  nav: { brief: "CEO Brief", briefVp: "Operations Brief", directors: "Directors", operations: "Operations", systems: "System Map", approvals: "Approvals", audit: "Audit log", ask: "Ask the Brain" },
  brief: {
    title: "Good morning.", morning: "Morning brief", generated: "Generated", how: "How was this written?",
    kpis: "Your numbers, against your targets", decisions: "Needs your decision", noDecisions: "Nothing is waiting for you.",
    exceptions: "What the agents flagged overnight", directors: "Directors", missing: "What the brain cannot answer yet",
    missingSub: "Agents say so when data is missing or a system is gated.",
  },
  actions: { approve: "Approve", reject: "Reject", open: "Open", explain: "Explain", requestChanges: "Request changes", showWork: "Show work" },
  demo: { start: "Start demo", reset: "Reset demo", next: "Next", back: "Back", end: "End demo" },
};
export type Dictionary = typeof en;
export const t = en;
