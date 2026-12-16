# Decisions

Judgment calls made where `HANDOFF.md` was silent or where two requirements pulled apart. Each one can be changed. Items marked **Confirm** need an answer from Gregory or the client.

## December 10 revision

- The current map represents the carrier’s stated inventory. Its 11 production entries include separate McLeod operations and Finance entries. Admin and Payroll remain distinct from both simulated executives. The November view preserves historical assumptions.
- Three AI clients are marked connected. The Grok trial is unconfirmed. Client-native apps remain separate. The proposed OS uses the planned internal service path. The prototype never contacts an external system.
- The December grouping puts DAT and PrePass outside production. BorderConnect is absent. Pricing, tolls and customs are examples only. The TMT API and proposed read-only SQL source have different status. Confirm exact fields, history and access before implementation.
- The capacity example checks selected TMT holds against Samsara by unit and hub, shop status and absence of an active load. The review queue repeats that check. A match is evidence of a hold. Maintenance still owns release.
- No client-specific host, employee identifier, service account or original architecture drawing belongs in a hosted build.

## Needs confirmation

| # | Item | What was done | Where |
|---|---|---|---|
| 1 | **Confirm:** LiteCheck category | Labeled "Operations", shown as "Operations (unconfirmed)" on the System Map. No tools, no KPIs, no directors attached. | `lib/config.ts` |
| 2 | **Confirm:** GMTransport category | Same as LiteCheck. | `lib/config.ts` |
| 3 | **Confirm:** company name | "Your Company", or `NEXT_PUBLIC_COMPANY_NAME`. | `config.company.name` |
| 4 | **Confirm:** fleet and driver counts | 420 trucks, 460 drivers. Every generated number scales from these. | `config.fleet` |
| 5 | **Confirm:** hub names, spellings, states | Indiana, Charlotte, Darien, Detroit, Columbus, Cincinnati. "Darien" was placed in Illinois and "Indiana" was given a central-Indiana point. Both are guesses used only to estimate mileage. | `config.hubs` |
| 6 | **Confirm:** department names | Six defaults from the handoff. | `config.directors` |
| 7 | **Confirm:** English or Spanish default | English. Copy for navigation and the CEO Brief sits in `lib/i18n/en.ts` so a Spanish file can be added. The toggle itself is not built. | `lib/i18n/en.ts` |

## Definitions

- **"This week" means the trailing 7 days ending yesterday** (Jan 13 to Jan 19). The demo clock is a Wednesday at 6:00 AM. A calendar week would hold two days of data and no Thursday, and the deadhead story is about Thursday. Screens say "last 7 days".
- **"Next week" for Workforce 105 is the calendar week starting Monday, Jan 25.**
- **Workforce 105 tile shows the fleet number (104.9%)** with the lowest hub beside it (Columbus 101.0%). Status follows the fleet number.
- **Cost per mile tile shows month to date ($2.03).** Its change line compares the last two trailing weeks.
- **On-time for the "premium lane" test uses four weeks**, not one, so a single late load does not flip a lane.
- **Status thresholds** (watch and off-target bands) are my choice. Targets came from the call. Bands are in `config.kpis`.
- **On-time target of 97%** is invented. The call gave no number.

## Storyline shaping

- The generator scales empty miles per hub and week so the KPI functions return the storyline numbers (fleet 5.4%, Detroit 8.1%). Tests assert this through the tools, not by reading constants.
- **Cost per mile and Detroit's empty miles.** The handoff says Detroit's empty miles are the second driver of cost-per-mile drift. Strictly, empty miles add cost and miles together, so they do not raise cost per *total* mile. The answer lists Detroit second, states the dollars (about $9,000 for the week), and says this plainly. I kept the handoff's ranking and did not invent a mechanism to make the math agree.
- "Other" cost is the balancing line that lands each month on $2.03 and $1.99.
- The synthetic fleet targets $100M of annual linehaul. The generator calibrates per-mile tariffs to the delivery mix and rounds to cents. The four-week sales ledger multiplied by 13 yields $100.02M. A market quote rounded to cents adds $2.62M across six lanes at full retention. The unrounded benchmark gap is $2.64M. Both are scenarios.
- The diesel series and FMCSA snapshot are invented values. The demo contains no payroll records. The FMCSA tool output says it is not the carrier's public record.
- The original two placeholder border destinations have been superseded by ten US gateway pairs, eight for Mexico and two for Canada. Dispatch bases and lane assignments remain illustrative. Lane mileage uses straight-line distances scaled by 1.18 domestically and 1.15 to the US side of a gateway. The map is for demonstration only.

## Tool layer

- **Added tools:** `mcleod.getCustomerScheduleChanges` (the evidence for why Detroit lanes came back empty) and `onprem_sql.getCostLedger` (cost by category and day). The handoff allows added tools. Both describe a kind of data, not a vendor endpoint. Whether McLeod exposes schedule changes, or where cost by category really lives, is a discovery question.
- **Extended the handoff types.** `ToolDefinition` gained `deniedReason` and `summarize`. `ToolContext` gained `traceId`, `instant`, `seeded`, `approval`. `ToolResult` gained `approvalId`. Nothing was removed.
- **Degraded calls still return data.** `tmt.getTireHistory` returns status `degraded`, the reason, and the 90 days it has.
- **`ADAPTER=live` throws** `NotImplementedError` naming the tool, and the app shows a full-page error. The handoff asked for "fails loudly".
- **The registry runs in the browser.** There is no backend, so `ADAPTER` and `DEMO_NOW` are passed to the client at build time through `next.config.ts`. A real build must move the registry server-side before any credential exists. See the README.
- **`samsara.getVehicleLocations` accepts an `at` time** so the fuel-card check can ask where a truck was. Only the one storyline truck has a real past position. For any other unit it returns the current position. This is a prototype shortcut.
- **Dashboards write audit events too.** Loading a page calls tools as "AI CEO" or "Operations Director". The audit log has a "this session only" filter.

## Agents and the brief

- **The overnight run is real code, not fixtures.** Exceptions, approvals, missing-data requests, and the brief are produced by plans calling the registry with a past timestamp and no wait. The recorded latency is still simulated.
- **Six exceptions, not five.** The five storyline threads plus the drafted eManifest, which ties the cross-border approval to something visible.
- **Asking to file an eManifest twice does not create two approvals.** The second answer points at the existing one.
- **Intents 2 through 5 call more tools than the handoff lists** (for example the schedule-change tool and the cost ledger). They call every tool the handoff names.
- **The live-LLM mode (section 9.3) is not built.** It is a stretch item and off by default.

## Roles

- **VP Operations sees:** Operations Brief, Operations director, System Map, Approvals (Operations only), Ask. **Hidden:** the Directors org view, other directors' pages, and the audit log, since the log shows other directors' activity. Direct links show a calm "not available for your role" card.
- **The VP brief hides the rate index tile** and the pricing and finance sentences.
- Role switching is a dropdown with no login. It demonstrates permissions. It is not access control.

## Interface

- **shadcn/ui is not installed through its CLI.** The sandbox could not reach its registry. Components are hand-written in the same style on Radix Dialog, Tailwind v4, and lucide icons. Swapping in generated shadcn components later is straightforward.
- **System font stack, Inter first if installed.** No font download at build time.
- **Tailwind v4** (what `create-next-app@15` ships).
- **Local visuals** use bundled connector icons and illustrative tractor photos. The portable copy needs no external files.
- **System Map → Nov 20** shows separate connections from PC Miler and Xpert Fuel into McLeod. The January preview illustrates proposed upgrades. Production access remains unverified.
- **Charts:** hub bars use blue when on target and amber or red when over, with the value printed on each bar. The deadhead trend axis starts at 4% and says so. On-time bars start at 90% and say so.
- **Fleet snapshot shows 80 rows at a time.** Search by unit number finds any truck.
- **Guided demo step 7 switches the role for you** and step 8 switches it back.
- **Dark theme** is a toggle in the top bar. It is not remembered across reloads.

## Gate and deployment

- **With no `DEMO_PASSCODE`:** local development is open. A production build shows a "no passcode set" notice instead of the app. I chose closed-by-default over the risk of a public deploy with no gate.
- The gate cookie holds a short hash of the passcode, not the passcode. It is a courtesy gate, as the handoff says.
- **Not deployed.** This was built in a sandbox with no Vercel access. `main` is ready to import into Vercel.
- **No Git remote.** The repo is local to the build session until it is pushed somewhere.

## Not built

- EN / ES toggle (stretch). The dictionary structure is in place.
- Live-LLM mode (stretch).
- Executing an approved write. By design.
- A map view. The handoff asked for a table.

## Fleet command update · December 15, 2026

This section supersedes the original notes about deployment status, director previews, table-only navigation and the absence of a remote. The source is the transportation-brain-demo GitHub repository. The [previous Netlify deployment](https://6b20bdd775ff03363949c389--transportation-brain-preview.netlify.app/) is the review baseline. The release uses the existing Netlify site and its open preview setting. The project is deployed manually from the GitHub main branch.

### Demonstration and data

- The interface uses the provisional name TruckingOS, keeps the simulation notice visible and supports both light and dark themes. Inter and the map are served locally. The original fictional clock, role names, fleet size, story events and operator targets remain. The 6 AM snapshot anchors the KPIs. Session decisions get their own timestamps.
- The November systems diagram informed the original inventory and dependency paths. PC Miler and Xpert Fuel appear via McLeod. The fuel compliance report has a scheduled SQL path. CONTPAQ i has a separate local HR path. The December role check denies both demo roles without returning records.
- The historical model includes mock records and four requests. The current diagram lists three pending requests. Desktop applications illustrate the slide. There is no external AI, MCP connection, database, payroll access or API. The January switch describes expected access and does not unlock fictional history.
- Added a local single-file export for a browser presentation. It embeds production CSS, Inter, vector geography and a mock-only bundle with a fragment router. It excludes the web gate and does not communicate with the Next server. It is safe to regenerate only with synthetic fixtures.

### Operations and financial estimates

- Positions and times for loaded units are derived from the same dispatched load used in the directory and truck lookup. Empty returns and crossings are approximations. The map uses Natural Earth geometry and a separate generated corridor graph. It does not infer paid miles from pixels. Playback interpolates trips for three hours on either side of dispatch. Totals and decision inputs remain fixed. Reduced motion starts paused. Large screens offer a five-story wall with direct links back to the work.
- Workforce 105 counts whole weekly load slots. A transfer conserves capacity across the network. Donors retain the target buffer. Early shop returns are contingent, bounded by the selected eligible work orders, and still need verification. The upper warning is a planning assumption for excess capacity. Validate that threshold, load equivalents, timing and equipment fit with dispatch.
- The proposed Thursday swaps cover a subset of planned empty miles. Their value uses the $1.98 discovery baseline. A prior week’s loss, an avoidable cost estimate and a realized saving are different measures.
- CEO Business compares twelve weekly periods. The latest four weeks of delivered loads drive account contribution. Linehaul uses contract rate times loaded miles. Day-level ledger costs are allocated across loaded and empty miles. Empty cost is a component of that allocation. The ledger already includes driver pay, fuel and tolls. Account results reconcile to the fleet. This is a management estimate with no claim to audited net income.
- Pricing annualizes four weeks by 13. The brief uses the raw market gap. A proposal rounds rates to cents per mile before calculating the change, so the two dollar values differ slightly. The downside scenario holds operating costs fixed as volume falls. The owner’s target is measured against whole-fleet modeled linehaul. The $100M+ company context could include income streams outside that denominator. Do not infer the full company P&L.
- The Operations diesel scenario uses assumed fuel economy. Finance holds recorded gallons constant over the displayed period. WEX amounts are rounded per receipt. Suspicious fills prompt review without attributing intent. Tire savings are gross purchase-price comparisons at the stated volume. A 90-day TMT sample cannot establish tire lifetime cost per mile.
- Coaching cutoffs are adjustable assumptions. Carrier information stays separate from individual driver scores. Driver hours and ETAs are indicative, with no automated regulatory, route or disciplinary decisions.

### Authority and continuity

- The tool registry mediates reads and holds every proposed write. Both roles can request a customs review. Only the CEO can decide it. An existing pending or approved filing prevents a second proposal for the same load. No tool executes a filing, a message or a dispatch change. The fuel investigation is a local follow-up.
- Dialogs and cached data follow role changes. Chat histories and weekly notes are separated by role. Both roles can work on shared Operations follow-ups. A role check is repeated on the decision itself. Reset invalidates outstanding plan calls and discards the old audit state.
- Weekly review uses simulated department owners and dates. Its downloadable HTML is generated locally and contains that role’s notes. State lasts until refresh or reset. No calendar invitations, emails or tickets are created.
- Still open for discovery are actual source permissions, identifiers, refresh cadence, accounting conventions, detention timestamps, equipment constraints, hub spellings, January upgrade fields, and the two unidentified use cases. See DEMO_REVIEW.md for the proposed validation sequence.

### Mobile experience

- Below 1024 CSS pixels, the bottom bar keeps the brief, fleet, questions and approvals one tap away. More sits under the right thumb and filters the remaining destinations by role. The desktop sidebar keeps its existing order.
- A compact map in the brief lets a vertical gesture scroll the page. The full fleet workspace supports one-finger pan, two-finger zoom, filtering, a resizable directory and full-screen tracking. A tap on the directory heading is an alternative to dragging.
- Mobile department records, proposed changes and source details open in sheets. A visible close button complements swipe dismissal. The phone tour replaces the tab bar and reserves the measured height of its controls, including the safe area.
- Blue marks primary actions and selection. Red, amber and green convey exceptions, risk, outcomes and target status alongside labels and values. The map retains its own labeled legend. Search and conversation use conventional controls without decorative sparkles.
- The preview is a browser application with a home-screen manifest and app icons. Opening the hosted preview requires connectivity. The separate self-contained HTML export works offline. Both use the same simulated records and session rules.

## Decision review and mobile dispatch

- The overnight review is an escalation policy for the demo. The CEO gets high risk, business decisions outside routine operations and actual uncovered contracted demand. Operations owns dispatch and the 105% reserve. Check the policy with the operator in discovery. Approval visibility continues to follow the original role boundaries.
- Match each finding to its request by run and department. Link to that request and retain handled findings in history. A proposed transfer replaces its planning prompt. Keep data quality follow-ups in Settings.
- Compare pricing against the proposed lanes, quoted cents per mile and retained volume. Revenue at break-even is distinct from profit. Compare a filing against dispatch, assigned tractor, driver availability and crossing before enabling approval. An approval only records a simulated decision.
- Desktop spreadsheet selection supports keyboard navigation, copy and review. Bulk decisions are intentionally unavailable. Cards are the initial layout on phones. The list offers a selectable second field at small widths.
- Architecture opens at the top, with overview and path navigation. Marks are offline identifiers from the supplied diagram or icon sets documented in the asset file. They imply no integration or endorsement. A neutral icon represents an unbranded request. The audio service is diagram-only.
- Six generated, illustrative tractor photos are assigned deterministically and reused by unit number. They are a visual aid. Real deployment would require a verified fleet inventory and a per-unit image source.
