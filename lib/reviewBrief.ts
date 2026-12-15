import { config, systemById } from "@/lib/config";
import { roleLabel, visibleTo } from "@/lib/permissions";
import { approvalLabel, followUps, type Topic } from "@/lib/review";
import type { Dashboard } from "@/lib/selectors";
import { logDownload } from "@/lib/store/review";
import { DEMO_NOW, dayToDateStr, formatDateTime, formatLongDate } from "@/lib/time";
import type { Role } from "@/lib/tools/types";

const escapeHtml = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");

const style = `
  *{box-sizing:border-box}
  body{max-width:920px;margin:0 auto;padding:36px 24px;color:#17243a;background:white;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-variant-numeric:tabular-nums}
  h1,h2,p{margin:0}
  h1{font-size:30px;letter-spacing:-.04em}
  h2{font-size:17px;letter-spacing:-.02em;margin:26px 0 9px;break-after:avoid}
  header{border-top:4px solid #2459da;padding-top:12px}
  header div,small,footer{font-size:12px;color:#53637c}
  header strong{color:#2459da;text-transform:uppercase;letter-spacing:.08em;font-size:11px}
  table{border-collapse:collapse;width:100%}
  tr,article{break-inside:avoid}
  th,td{border-bottom:1px solid #dfe4ed;padding:7px;text-align:left;vertical-align:top}
  th{background:#eef3fb;font-size:12px}
  article{border-top:1px solid #dfe4ed;padding:10px 0}
  article b{font-size:14px}
  article p{margin-top:3px;color:#33465d;font-size:13px}
  aside{border-left:3px solid #2459da;white-space:pre-wrap;overflow-wrap:anywhere;background:#f0f5ff;margin:7px 0;padding:6px 10px}
  footer{border-top:1px solid #dfe4ed;margin-top:32px;padding-top:12px}
  @media print{body{padding:0;font-size:11px}h1{font-size:23px}article b,article p{font-size:11px}h2{font-size:14px}small{font-size:10px}}
`;

// Portable, printable report. All dynamic content is escaped, including notes.
// The file has no links, scripts, fonts or other network dependencies.
export function meetingBrief(role: Role, data: Dashboard, topics: Topic[]) {
  const esc = escapeHtml;
  const visible = visibleTo(role, topics).filter((t) => t.viewer === role);
  const actions = followUps(visible);
  const owner = role === "ceo";
  const metrics = data.tiles.filter((t) => owner || t.id !== "rateIndex");
  const record = (t: Topic) => {
    const status = t.approval ? approvalLabel[t.approval.status] : t.reviewed ? "Reviewed" : "Open";
    const when = t.approval?.decidedAt ? ` · ${t.approval.decidedBy} · ${formatDateTime(t.approval.decidedAt)}` : "";
    const systems = t.systems.map((id) => systemById(id)?.name ?? id).join(" + ");
    return `<article>
      <small>${esc([t.id, t.department, status + when, systems].filter(Boolean).join(" · "))}</small>
      <br><b>${esc(t.title)}</b><p>${esc(t.detail)}</p>
      <p>${t.approval ? "Proposal" : "Next step"} · ${esc(t.task)}</p>
      ${t.note.trim() ? `<aside>${esc(t.note.trim())}</aside>` : ""}
    </article>`;
  };
  const group = (section: Topic["section"]) => visible.filter((t) => t.section === section).map(record).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'">
    <title>Weekly review · ${esc(roleLabel(role))} · ${dayToDateStr(0)}</title><style>${style}</style></head><body>
    <header><strong>TruckingOS · L10 · Simulated meeting brief</strong>
    <h1>Weekly review</h1><div>${esc(roleLabel(role))} · ${esc(formatLongDate(DEMO_NOW))} · ${visible.filter((t) => t.reviewed).length} of ${visible.length} items discussed</div></header>
    <h2>Scorecard</h2><table><thead><tr><th>Measure</th><th>Period</th><th>Current</th><th>Goal</th><th>Movement</th></tr></thead>
    <tbody>${metrics.map((t) => `<tr><td>${esc(t.label)}</td><td>${esc(t.period)}</td><td><b>${esc(t.display)}</b></td><td>${esc(t.target)}</td><td>${esc(t.delta)}</td></tr>`).join("")}</tbody></table>
    <h2>Follow-ups</h2>${actions.length ? `<table><thead><tr><th>Action</th><th>Owner</th><th>Due</th><th>Status</th></tr></thead><tbody>${actions.map((t) =>
      `<tr><td>${esc(t.id)} · ${esc(t.title)}</td><td>${esc(t.assignment!.owner)}</td><td>${esc(t.assignment!.due)}</td><td>${t.assignment!.done ? "Done" : "Open"}</td></tr>`).join("")}</tbody></table>`
      : "<p>No follow-ups assigned.</p>"}
    <h2>Decision register</h2>${group("decisions")}
    <h2>Issues</h2>${group("issues")}
    <h2>Data requests</h2>${group("requests")}
    <footer>${esc(config.company.name === "Your Company" ? "TruckingOS" : config.company.name)} · Prototype. All data is simulated. Notes belong to this role. No approvals were executed and no notifications were sent.</footer>
    </body></html>`;
}

export function downloadBrief(role: Role, dashboard: Dashboard, topics: Topic[]) {
  const file = new Blob([meetingBrief(role, dashboard, topics)], { type: "text/html;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = `weekly-review-${role}-${dayToDateStr(0)}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  logDownload();
}
