# Transportation Brain demo review

December 15, 2026 · Prototype assessment for the owner and VP Operations

## Takeaway for the meeting

Start with **“Which decision actually needs me this morning?”** Show Detroit’s missing return freight, the capacity gap in Columbus and the exposure on six contracts. Follow one decision down to the load or receipt, change an assumption, hand it to an owner and come back to the weekly meeting. That sequence demonstrates the value of bringing these systems together.

The model annualizes four weeks of linehaul sales to **$100.02M**. Repricing the six qualifying lanes to simulated market rates at full retention would add about **$2.62M a year** in linehaul revenue. That is approximately **12.7% on those lanes and 2.62% across the fleet**. It still leaves about **$7.38M** to reach even the lower end of the 10–15% goal. In Pricing & revenue, lower retained volume through roughly 89% and watch the upside disappear. The exercise exposes what else the team needs to learn before setting a target.

All figures below belong to a repeatable fictional scenario. The November 20 discussion, the supplied architecture diagram, [handoff](HANDOFF.md) and [original preview](https://6b20bdd775ff03363949c389--transportation-brain-preview.netlify.app/) informed the review. The baseline code was revision `da77936`. The live review included the CEO brief, Operations, system inventory, unit lookup and a switch to VP Operations. I also inspected the source, scripted plans, permissions, data generators and tests. I did not connect to the carrier’s systems.

## Rating the original

**5.1/10 for decision coverage.** This is a judgment about the original demo’s usefulness to the two roles. Each area has equal weight. Scores of 1–3 mean mostly absent or illustrative, 4–6 mean a useful view with a partial workflow, 7–8 mean decisions have supporting evidence and 9–10 require a complete, repeatable path including exceptions. The original handoff intentionally scoped several areas as previews. The table scores against the broader operating system requested now.

| Function | Original /10 | What the original demonstrated | What to try now |
| --- | ---: | --- | --- |
| Morning brief | 7 | Five coherent KPIs and explanations, limited customer economics | Switch Operations to Business. Compare 12 weeks, then open a customer to inspect margin, service, lanes and empty cost. |
| Operations | 7 | Useful deadhead analysis and capacity projections, limited ability to change a plan | Compare Thursday returns, rebalance Columbus and check the effect on the donating hubs. |
| Fleet visibility | 2 | Table and individual truck lookup | Open Fleet map, follow 4417, scrub time, change performance layers or start Wall mode. |
| Pricing | 3 | A strong underpricing question, a preview page and a prebuilt proposal | Explore 54 lanes. Price the six candidates, change volume assumptions and review a rate proposal. |
| Other department work | 2 | Five departments were previews including Pricing | Investigate a fuel exception, review shop releases, prepare driver coaching and compare a customs draft to dispatch. |
| System coverage | 5 | Inventory with connections and dependencies, little record-level exploration | Run 19 simulated reads in System Map. Compare the January assumptions with current limitations and inspect sample inputs and results. |
| Ask the Brain | 7 | Ten useful scripted plans and an honest fallback. Existing chat remained visible after changing roles in the preview. | Try 15 intents, inspect the trace and switch roles. Conversation history is separated. |
| Approvals | 8 | Seeded requests, evidence and explicit human decisions | Draft a dispatch check-in, capacity transfer, customs request or repricing. Check pending work, decide, and see the history. |
| Audit and evidence | 8 | Registry, call results, denials and a trace drawer | Trace a customer statement, map, department or individual source read. Compare CEO payroll totals with the VP denial. |
| Weekly execution | 2 | Missing-input cards without an accountable follow-up cycle | Assign a data request, enter a due date, record a decision, add a private note and download the meeting brief. |

## A five-minute presentation

| Time | Show | Decision to make |
| --- | --- | --- |
| 0:00 | CEO Brief → Business | Which customers consume margin despite healthy revenue? Switch from sales to operating ratio and inspect one account. |
| 0:40 | Fleet map → Wall mode | Let a network view fly to an exception. Pause the stories, advance to Columbus, then open Balance capacity. Click a unit any time to inspect the dispatch record. |
| 1:30 | Operations → Workforce 105 | Columbus needs 13 weekly slots to reach its cushion. Auto-balance projects 105.1% with four reassigned slots and nine contingent on two shop releases. Remove a release. Check the donor before asking for approval. |
| 2:10 | Operations → Deadhead | Two Thursday swaps could cover 471 of 1,508 planned empty miles. At the $1.98 reference cost, the illustrative exposure is about $933. Keep the prior week’s Detroit loss separate. |
| 2:45 | Pricing & revenue | Compare whole-fleet lift with the gain on selected lanes, then reduce retention. Two lanes already have a pending proposal. |
| 3:30 | Finance or Cross-border | Check the WEX pair against the historical unit ping. Alternatively, inspect draft L-20417 and route it to a human. A flag warrants investigation. No communication or filing occurs. |
| 4:00 | Ask the Brain → System Map | Switch to VP Operations, ask for driver payroll, inspect the denial. Switch back. Try TMT history and show the 90-day limit. |
| 4:35 | Weekly review → Data requests | Assign detention data to an owner, set the next review date and download the brief. Reset before the next presentation. |

The **Start demo** button also runs a self-guided 15-step version. In Wall mode use the arrow buttons or keyboard arrows to advance, pause the stories to stay on a decision, and Escape to return. Map time and story rotation have separate playback controls.

## How the supplied diagram maps to the prototype

The slide and handoff describe 15 source entries including on-prem SQL, plus four requests. **13 systems have sample records, 2 await use-case confirmation, and 4 are requests.** There are 19 read operations and five approval-only actions in the registry. A diagram connection describes the supplied inventory. It does not certify an API or imply a working credential.

| Input or dependency | Demonstrated use | Confirmation needed |
| --- | --- | --- |
| McLeod | Load and lane summaries, availability, demand and pickup changes. Draft a reassignment, check-in, rate change or capacity transfer. | Dispatch identifiers, schedule history, which data the upgrade exposes, and ownership of each proposed change. |
| Samsara | Unit position, last ping, driver hours, coaching scores, connection to loads and historical fuel checks | Driver-to-unit handoffs, time zones, latency and stale ping rules. |
| PC Miler and Xpert Fuel through McLeod | Practical miles and fuel-plan compliance. The architecture shows the scheduled SQL path for the compliance report. | Export cadence, route options, update timestamps and join keys. |
| TMT | Open work, units out of service, return dates and limited tire history | Verify release dates with the shop and obtain full install-to-removal history. |
| WEX, PrePass, DOE/EIA | Receipts, tolls, bypass counts, diesel reference and fuel sensitivity | Reconcile card assignments, discounts and posted versus transaction time. |
| On-prem SQL and CONTPAQ i | Cost ledger and a separate local payroll reporting path. CEO can inspect departmental totals. | Confirm account allocation, currency, reporting periods and access policy. |
| DAT | Compare service and contract linehaul rates with synthetic lane benchmarks | Confirm equipment, contract versus spot, sample windows and whether rates include fuel. |
| FMCSA | Illustrative carrier snapshot alongside driver coaching | Confirm the entity, source dates and definition of each measure. |
| BorderConnect | Match dispatch, tractor and manifest status. Draft for human review. No submission. | Map the destructive action, authorization, duplicate checks, correction process and confirmation receipts first. |
| LiteCheck and GMTransport | Listed with scope unconfirmed | Ask for one actual report, the decision it changes and the data owner for each. |
| Argus TPS, Ryder LMS, Cargado and hotelengine | Shown as requested. No data is fabricated for these four. | Confirm priorities and access. The slide raises an availability issue for the hotel API. |

System Map also shows Claude, ChatGPT, Perplexity and Grok as clients of the proposed shared access layer. Desktop apps including Microsoft 365, Box, ZoomInfo and PLAUD are architectural context. Their accounts and documents are never read. The unlabeled SoundCloud mark has no defined freight workflow and is excluded from the connector count. No assumption was made about the carrier’s identity from the server label.

## Design research applied

- [God’s Eye View](https://github.com/bilawalsidhu/gods-eye-view) informed the flight between places, following a moving object and switching time and layers without losing the selected record. The fleet display uses an original local road map optimized for the carrier’s six illustrative hubs.
- [Samsara fleet tracking](https://www.samsara.com/uk/products/telematics/gps-fleet-tracking) and its [trip-history example](https://www.samsara.com/pdf/docs/driver-id-solution-guide.pdf#page=4) informed the distinction between a current ping, historical movement and a projection. The nearest town and remaining miles follow playback. The ping, speed and driver hours belong to the dispatch snapshot.
- [McLeod driver management](https://www.mcleodsoftware.com/solutions/driver-management-software/) links scheduling, assignments and driver activity. The planner therefore shows how capacity changes at the hub giving up work, as well as the hub that receives it.
- [DAT’s lane-rate overview](https://www.dat.com/solutions/truck-load-rates) and [benchmark definitions](https://iq.support.dat.com/5-benchmark-90c09162/video-rate-definition-benchmark-rate-preferences-cda696a5) informed the lane-by-lane comparison. The simulation assumes comparable linehaul rates and exposes retained volume as a separate risk.
- [Natural Earth roads](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/roads/) and its [public-domain map data](https://www.naturalearthdata.com/about/terms-of-use/) make the geographic display work offline. [Map provenance and regeneration](lib/geo/README.md) explain the approximations.

## What to prove before a pilot

1. **Reconcile a completed week.** Obtain approved, de-identified exports. Match load, lane, driver, tractor, maintenance and transaction keys. Compare totals to the team’s actual weekly scorecard and accounting close. Count missing, late and duplicate records.
2. **Validate the operating definitions.** Confirm which miles are billed, on-time windows, who owns detention timestamps, currency conversion, linehaul and surcharge treatment, equipment classes and the meaning of Workforce 105. Define the acceptable upper bound with Operations.
3. **Shadow two decisions.** Start with return loads and available capacity. Keep the planner read-only. Compare forecasts with actual service, cost, released tractors, recovered miles and manager time spent. Record where a recommendation failed.
4. **Establish authority and persistence.** Authenticate real users on the server, enforce source access there, isolate sensitive records, retain evidence and record approvals durably. A role switcher and browser memory are demonstration conveniences.
5. **Evaluate a narrow write separately.** Require named authority, a fresh-state check, duplicate prevention, confirmation and reconciliation. Keep customs submission disabled until the process has been reviewed with its owner.
