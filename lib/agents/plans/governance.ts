import { config } from "@/lib/config";
import { forMyDecision, visibleTo } from "@/lib/permissions";
import { useApprovalsStore } from "@/lib/store/approvals";
import { useSession } from "@/lib/store/session";
import type { ManifestRow } from "@/lib/tools/catalog";
import type { Plan } from "@/lib/agents/run";

const statusText: Record<ManifestRow["status"], string> = { accepted: "already filed and accepted", draft_ready: "drafted and ready, not filed", not_started: "not started" };

/** Intent 7. "File the eManifest for load L-20417" */
export const manifestPlan = (loadId: string): Plan => async (ctx) => {
  const st = await ctx.call<{ manifests: ManifestRow[] }>("borderconnect.getManifestStatus", { loadIds: [loadId] });
  const m = st.data?.manifests[0];
  if (!m) {
    return {
      answer: `I did not file anything. I cannot find a cross-border load **${loadId}** that needs an eManifest. Check the load number, or ask me which manifests are open.`,
      reasoning: "Checked the sample customs records. No manifest record exists for that load, so there is nothing to draft.",
    };
  }
  if (m.status === "accepted") {
    return { answer: `Nothing to file. The eManifest for load **${loadId}** (${m.lane}, unit ${m.unit}) is ${statusText[m.status]}.`, reasoning: "Read the manifest status in the example. It is already accepted, so no filing is needed." };
  }
  if (m.status === "not_started") {
    return { answer: `No draft exists for **${loadId}**. Ask the customs desk to prepare it first. Nothing was filed or queued.`, reasoning: "The sample record has no draft. BorderConnect access is unconfirmed." };
  }
  const decided = useApprovalsStore.getState().approvals.find(a=>a.toolId==="borderconnect.submitManifest" && a.status==="approved" && (a.args as {loadId?:string}).loadId===loadId);
  if (decided) return { answer: `**${loadId}** already has a recorded approval. Nothing was filed, and I did not create another request.`, reasoning:"Matched the draft to the existing simulation decision." };
  const existing = useApprovalsStore.getState().approvals.find((a) => a.toolId === "borderconnect.submitManifest" && a.status === "pending" && (a.args as { loadId?: string })?.loadId === loadId);
  let approvalId = existing?.id;
  if (!existing) {
    const r = await ctx.call("borderconnect.submitManifest", { loadId, crossing: m.crossing }, {
      approval: { directorSlug: "crossborder", risk: "high", rationale: `Load ${loadId} (${m.lane}, unit ${m.unit}, ${m.customer}) needs its eManifest filed before it reaches ${m.crossing}. The draft is ready.` },
    });
    approvalId = r.approvalId;
  }
  if (ctx.role !== "ceo") return {
    answer: `**${loadId}** has a draft at ${m.crossing}. ${existing ? "The request is already with the CEO." : "I queued it for the CEO to review."} Nothing was filed.`,
    reasoning: "Matched the sample draft to the approval queue. The CEO reviews this simulation. Confirm actual release authority with the customs team.",
    links:[{ label:"Track cross-border units", href:"/fleet?status=border" }],
  };
  return {
    answer:
      `**I did not file it.** This is a filing rehearsal. BorderConnect access is unconfirmed.\n` +
      `- Load **${loadId}**: ${m.lane}, unit ${m.unit}, for ${m.customer}. The manifest is ${statusText[m.status]}.\n` +
      (existing ? `- A filing request for this load is already waiting in approvals as **${approvalId}**. I did not create a second one.` : `- I drafted the filing request and put it in approvals as **${approvalId}**. It is marked high risk.`) +
      `\nNothing was sent to the customs system.`,
    reasoning: "The November drawing flagged filing as destructive. December omits BorderConnect. The simulated request goes to review without any external call.",
    links: [{ label: "Open approvals", href: "/approvals" }],
    facts: { loadId, approvalId },
  };
};

/** Overnight: eManifest Prep drafts the one filing that is ready. */
export const crossBorderWatchPlan = (seededLoadId: string): Plan => async (ctx) => {
  const st = await ctx.call<{ manifests: ManifestRow[] }>("borderconnect.getManifestStatus", {});
  const all = st.data?.manifests ?? [];
  const m = all.find((x) => x.loadId === seededLoadId);
  if (m && ctx.propose) {
    await ctx.call("borderconnect.submitManifest", { loadId: m.loadId, crossing: m.crossing }, {
      approval: { directorSlug: "crossborder", risk: "high", rationale: `Load ${m.loadId} (${m.lane}, unit ${m.unit}, ${m.customer}) is on the road toward ${m.crossing}. The eManifest draft is complete and needs a person to release it.` },
    });
  }
  const drafted = all.filter((x) => x.status === "draft_ready").length;
  const notStarted = all.filter((x) => x.status === "not_started").length;
  return {
    answer: `In the filing simulation, ${all.length} cross-border loads are on the road. ${all.length - drafted - notStarted} manifests are accepted, ${drafted} are drafted and waiting, and ${notStarted} are not started.${m ? ` I queued the filing for ${m.loadId} for approval. I did not file it.` : ""}`,
    reasoning: "Read manifest status for every cross-border load on the road. I chose one completed draft for approval. Filing is never automatic.",
    links: [{ label: "Open approvals", href: "/approvals" }],
    facts: { total: all.length, drafted, notStarted, loadId: m?.loadId },
  };
};

/** Intent 8. "What changes when the McLeod and TMT upgrades land?" Reads config only. */
export const upgradesPlan: Plan = async () => {
  const jan = config.systems.filter((s) => s.january);
  const direct = jan.filter((s) => s.badges.includes("Upgrade in January"));
  const dependent = jan.filter((s) => !s.badges.includes("Upgrade in January"));
  const gated = config.systems.flatMap((s) => Object.entries(s.degradedTools ?? {}).map(([, reason]) => `${s.name}: ${reason}`));
  return {
    answer:
      `The December 10 map lists McLeod operations and the TMT API in production. TMT SQL and ExpertFuel views are next. The November plan for **${direct.map((s) => s.name).join(" and ")}** assumed January upgrades. Timing is unconfirmed.\n` +
      `Limits in this simulation\n` + gated.map((g) => `- ${g}`).join("\n") + `\n` +
      `Earlier expectations\n` + direct.map((s) => `- **${s.name}**: ${s.january}`).join("\n") + `\n` +
      `Earlier dependencies\n` + dependent.map((s) => `- **${s.name}**: ${s.january}`).join("\n") + `\n` +
      `Confirm available fields and history with IT. The January scenario is archived under November 20 on the System Map.`,
    reasoning: "This answer reads the system inventory, not a live system. It lists what is marked as limited today and what the upgrades are expected to change. Nothing here was measured.",
    links: [{ label: "Open System Map", href: "/systems" }],
  };
};

/** Intent 10. "What do you need from me?" Reads the approvals queue and the missing-data list. */
export const needsPlan: Plan = async (ctx) => {
  const approvals = visibleTo(ctx.role, useApprovalsStore.getState().approvals.filter((a) => a.status === "pending"));
  const missing = visibleTo(ctx.role, useSession.getState().brain.missing);
  const mine = approvals.filter(a=>forMyDecision(ctx.role,a));
  const lines = [
    mine.length ? `**${mine.length} decision${mine.length === 1 ? "" : "s"}** waiting for you.` : "No approvals need your decision.",
    ...mine.map((a) => `- ${a.id} · ${a.title} (${a.risk} risk). ${a.rationale}`),
    approvals.length > mine.length ? `${approvals.length-mine.length} more with department leads. See the full queue in Approvals.` : "",
  ].filter(Boolean);
  return {
    answer: lines.join("\n"),
    reasoning: "Applied the same role and escalation rules as the morning brief. Each decision links to its evidence. Data follow-ups live in Settings.",
    links: [...mine.map(a=>({label:"Review "+a.id,href:"/approvals?review="+a.id})),{label:"Open approvals",href:"/approvals"},{label:"Data maintenance",href:"/settings"}],
    facts: { approvals: approvals.length, missing: missing.length },
  };
};

/** Overnight missing-data checks. */
export const tireMissingPlan: Plan = async (ctx) => {
  const r = await ctx.call<{ availableDays: number; installs: number; programShare: number }>("tmt.getTireHistory", { days: 365 });
  return {
    answer: "I cannot compute tire cost per mile beyond 90 days. Our sample has 90 days of TMT history. Confirm how much the API and planned SQL views can supply.",
    reasoning: `Asked the maintenance system for a year of tire records. It returned ${r.data?.availableDays ?? 90} days and reported: "${r.message ?? ""}" Tire cost per mile needs the full life of a tire, so the number would be wrong if I computed it now.`,
    facts: { status: r.status },
  };
};
export const detentionMissingPlan: Plan = async (ctx) => {
  await ctx.call("mcleod.getLoads", { status: "in_transit" });
  return {
    answer: "Detention time is not captured anywhere I can read. Who records it?",
    reasoning: "Loads carry a pickup time and a delivery time. No field I can read records when a truck arrived at a dock or how long it waited. Without that I cannot tell late deliveries caused by us from ones caused by the customer.",
  };
};
export const argusMissingPlan: Plan = async () => ({
  answer: "Argus TPS is not connected. I cannot include it in lane profitability.",
  reasoning: "The system inventory lists Argus TPS as requested, not connected. Lane profitability is built only from systems I can read today.",
});
