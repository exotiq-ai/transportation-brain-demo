# Transportation Brain: Clickable Prototype
## Claude Code Handoff

**Owner:** Gregory Ringler
**Written:** 2026-12-14
**Purpose:** A clickable, deployable prototype that shows a trucking company owner (Pepe) what an AI "brain of the operation" looks like for him and for one department head. It is a sales and alignment asset for a paid discovery engagement. It is not the product.

**Read this whole file before writing code.** Where this spec is silent, make a sensible decision, keep moving, and log it in `DECISIONS.md`. Do not stop to ask questions unless something in section 16 blocks you.

---

## 1. Context in one page

Pepe owns a contract-freight carrier with cross-border US/Mexico operations and $100M+ in revenue. His four-person IT team has built one MCP server that connects about a dozen operational systems to four AI clients on every leader's desktop. He wants to go further:

1. A virtual **AI CEO agent** that sees every system.
2. **AI directors** per department, each with its own agents and a dashboard.
3. Agents that watch KPIs, flag deviations, request missing data, and run forecasts.
4. The owner buys back his time.

What he has today is plumbing. What he has not seen is the experience: what he opens in the morning, what a director sees, how an agent explains itself, and how risky actions get approved. This prototype shows that experience.

**We have no API access to any of his systems.** Every tool call in this prototype is simulated. The simulation must be built so that real connectors can replace the mocks later without touching UI code (section 7).

### The business facts the demo should reflect

These came from a recorded call. Use them as the demo's baseline numbers.

| Fact | Value |
|---|---|
| Cost per mile | $1.98 |
| Deadhead (empty miles) | about 5%, target 5.0% |
| Industry deadhead he cited | about 10% |
| "Workforce 105" | weekly driver capacity vs. demand, target 105% |
| Growth posture | controlled, max about 5% a year |
| Pricing goal | reprice as a premium carrier for a 10 to 15% revenue lift with no new equipment |
| Staffing rule | no new hires, "do more with less" |
| Tire program | sourced at $87 vs. $300 domestic, 1,000 to 2,000 a year |
| Timing | McLeod and TMT upgrades land in January and unlock more APIs |

### Things that are NOT confirmed. Keep them in config, never hard-coded.

| Item | Status | Handling |
|---|---|---|
| Company name | Unconfirmed | `config.company.name`, default `"Your Company"` |
| Fleet size, driver count | Unknown | `config.fleet.trucks` default `420`, `config.fleet.drivers` default `460` |
| Hub list | Heard as Indiana, Charlotte, Darien, Detroit, Columbus, Cincinnati. Spellings unverified. | `config.hubs[]`, editable in one file |
| Department list | Not specified by Pepe | `config.directors[]`, defaults in section 5.2 |
| Lane names, customers, driver names | Invented | Generated, obviously fictional (section 8.4) |

---

## 2. Goals and non-goals

### Goals

1. Pepe recognizes his own operation within 10 seconds: his systems, his KPIs, his targets.
2. A five-minute guided demo tells one coherent story (section 12).
3. Every agent answer shows its work: which systems it called, with what arguments, and what came back.
4. Risky actions never execute. They land in an approvals queue.
5. Permissions are visible: the same question gets a different answer for the CEO and for a VP.
6. The mock layer is cleanly swappable for real connectors.

### Non-goals

- No real API calls to McLeod, Samsara, TMT, or anything else.
- No real LLM calls by default (section 9). Responses are scripted and deterministic.
- No authentication system. One shared passcode gate only (section 13).
- No database. All data is generated in memory from a fixed seed.
- No mobile-first design. Desktop at 1440px is the target. It must not break at 1024px.
- No real company data, real driver names, or real customer names anywhere in the repo.

---

## 3. Honesty rules (non-negotiable)

This will be shown to a client. It must never be mistaken for live data or a working integration.

1. A persistent banner on every page: **"Prototype. All data is simulated."**
2. Every tool-call trace carries a visible `SIMULATED` tag.
3. Systems that are not connected today are never shown as connected (section 6 gives the status of each).
4. No vendor logos. Render system names as text chips with a neutral icon by category. Do not download or recreate third-party logos.
5. No invented claims about what a vendor API can do. Tool descriptions say "simulated" and describe the kind of data, not specific vendor endpoints.

---

## 4. Stack

| Layer | Choice | Why |
|---|---|---|
| Framework | Next.js 15, App Router, TypeScript strict | Deploys to Vercel, which Pepe's team already targets |
| Styling | Tailwind CSS + shadcn/ui | Fast, consistent, easy to restyle |
| Charts | Recharts | Sufficient for line, bar, sparkline |
| System map | React Flow (`@xyflow/react`) | Interactive node graph |
| State | Zustand | Role, demo mode, approvals, audit log |
| Data | In-memory generators with `seedrandom` | Deterministic, no backend |
| Icons | lucide-react | Neutral category icons |
| Tests | Vitest for KPI math and tool registry; Playwright smoke test for the demo path | Keeps the demo from breaking |

Package manager: pnpm. Node 20+.

---

## 5. Information architecture

Left sidebar navigation, top bar with company name, role switcher, demo-mode button, and the simulated-data banner.

```
/                     CEO Brief (home)
/directors            Director org view
/directors/operations Operations Director (fully built)
/directors/[slug]     Other directors (preview state)
/systems              System Map
/approvals            Approvals queue
/audit                Audit log
/ask                  Ask the Brain (also available as a slide-over on every page)
```

### 5.1 CEO Brief (`/`)

The page Pepe opens at 6 a.m. It answers: what happened, what needs me, what is coming.

**Layout, top to bottom:**

1. **Morning brief card.** Three to five sentences written in plain language, generated from the seeded scenario (section 8.5). Timestamped "Generated 5:45 AM". A "How was this written?" link opens the trace drawer showing the tool calls behind each sentence.
2. **KPI row.** Five tiles:
   - Deadhead % (target 5.0%)
   - Cost per mile (baseline $1.98)
   - Workforce 105 (next week, target 105%)
   - Rate index (fleet average vs. market, target 100+)
   - On-time delivery %
   Each tile: current value, delta vs. last week, target, 8-week sparkline, status color. Clicking a tile opens its director page section.
3. **Needs your decision.** Up to three items pulled from the approvals queue, each with Approve / Reject / Open.
4. **Exceptions feed.** Ranked list of deviations the agents flagged overnight. Each row: severity, one-line summary, owning director, source systems as chips, "Explain" button that opens the trace drawer.
5. **Director status strip.** One card per director: name, health (green / amber / red), open exceptions count, one-line status.
6. **Missing data requests.** Two or three items where an agent says it cannot answer something because data is missing or a system is gated. This demonstrates the "agents request missing data" part of the vision.

### 5.2 Directors (`/directors`)

An org chart: **AI CEO** at the top, directors beneath, agents beneath each director.

Default directors (configurable):

| Slug | Name | State in prototype | Example agents |
|---|---|---|---|
| `operations` | Operations | **Fully built** | Deadhead Analyst, Capacity Planner, Dispatch Monitor, On-Time Tracker |
| `pricing` | Pricing and Revenue | Preview | Lane Profitability, Rate Index Monitor, Contract Renewal Watch |
| `maintenance` | Maintenance and Assets | Preview | Tire Program, Work Order Triage, Asset Protection |
| `safety` | Safety and Compliance | Preview | Driver Coaching, FMCSA Watch, Inspection Tracker |
| `finance` | Finance | Preview | Fuel Spend, Cost per Mile, Payroll Summary (restricted) |
| `crossborder` | Cross-Border | Preview | eManifest Prep, Crossing Delays |

"Preview" means: a real page with the director's KPI list, agent roster, and source systems, plus two or three static sample exceptions, under a clear ribbon: **"Preview. Built out after Operations."** Do not fake depth on preview pages.

Clicking any agent opens a side panel: what it watches, how often it runs, which systems it reads, whether it can write (almost none can), and its last three findings.

### 5.3 Operations Director (`/directors/operations`)

The one deep page. This is what a VP of Operations would live in.

**Sections:**

1. **Director summary.** A short written status from the Operations Director agent, plus health and open exception count.
2. **KPI panel with tabs:**
   - **Deadhead.** 12-week trend line with the 5.0% target line and a 10% "industry" reference line. Breakdown by hub (bar chart). Table of the ten worst lanes by empty miles this week.
   - **Workforce 105.** Capacity vs. demand by week for the next four weeks, by hub. Highlights the week that falls short. Shows the drivers of the gap (time off, hours-of-service limits, trucks in the shop).
   - **Cost per mile.** Stacked breakdown (fuel, driver pay, maintenance, tolls, other) with the $1.98 baseline. Month to date vs. last month.
   - **On-time.** By hub and by customer tier.
3. **Lane table.** Sortable and filterable: lane, loads this week, loaded miles, empty miles, deadhead %, revenue per mile, market rate, rate index. Row click opens a lane detail drawer.
4. **Exceptions for this director.** Same row component as the CEO Brief, filtered.
5. **Agent roster.** Cards for each agent with last-run time and status.
6. **Fleet snapshot.** A simple table (not a map) of trucks: unit number, driver (fictional), status, last known location as city and state, current load, hours remaining. Search by unit number. This supports the "where is truck X" demo moment.

### 5.4 System Map (`/systems`)

An interactive version of Pepe's own architecture slide, rebuilt with honest statuses and with the layers his slide is missing.

**Graph layout, left to right:**

```
[Source systems] -> [Data layer] -> [Gateway: roles + audit] -> [AI CEO] -> [Directors] -> [People]
```

The **Data layer** and **Gateway** nodes are the point of this page. Render them with a "Proposed" badge and a short explainer when clicked:

- **Data layer:** "One place where a KPI is defined once, so every agent and every dashboard returns the same number."
- **Gateway:** "Every request carries a role. Every call is logged. Write actions require a person."

**Each source node** shows name, category, and a status badge (section 6). Clicking a node opens a panel with:

- What kind of data it holds
- Access mode: read, read via another system, write-restricted, not connected
- Which KPIs depend on it
- Which directors use it
- What changes in January, if anything

**Controls above the graph:**

- Filter by status
- Toggle: "Today" vs. "After January upgrades" (changes the status of McLeod- and TMT-dependent items)
- Toggle: "Show data sensitivity" (highlights payroll and customs nodes)

### 5.5 Approvals (`/approvals`)

Human-in-the-loop queue. Nothing here ever executes a real action.

Each request: title, requesting agent, target system, what it would change, why, supporting evidence (trace link), risk level, and Approve / Reject / Request changes. Approving shows a toast "Approved. In the live system this would be sent to [system]. Nothing was sent." and writes an audit event.

Seed four requests (section 8.5).

### 5.6 Audit log (`/audit`)

A reverse-chronological table of every simulated tool call, agent run, permission denial, and approval decision. Columns: time, actor (agent or person), role, action, system, result, simulated flag. Filter by actor, system, result. Row click opens the trace drawer.

Events created during the session (questions asked, approvals clicked, role switches) append live.

### 5.7 Ask the Brain (`/ask` and slide-over)

A chat interface. Section 9 specifies behavior. Suggested-question chips are always visible so a demo never stalls on a blank input.

### 5.8 Trace drawer (global component)

Opens from any "Explain" or "How was this written?" link. Shows, in order:

1. The question or trigger
2. The role it ran under
3. Each tool call: system chip, tool name, arguments, simulated latency, result preview (collapsed JSON), `SIMULATED` tag
4. Any permission check and its outcome
5. The reasoning summary (two to four plain sentences)
6. The final answer

This component is the most important piece of the prototype. Make it excellent.

---

## 6. System inventory and statuses

Use these names exactly as written. They are copied from Pepe's slide.

| System | Category | Status today | Notes for the node panel |
|---|---|---|---|
| Samsara | Telematics | Connected | Truck location, engine data, driver behavior |
| McLeod | TMS | Connected, upgrade in January | Loads, dispatch, customers, lanes |
| TMT | Maintenance | Connected, upgrade in January | Work orders, parts, tire records |
| PC Miler | Routing and mileage | Via McLeod | Reached through McLeod, not directly |
| Xpert Fuel | Fuel optimization | Via McLeod | Compliance report syncs to on-prem SQL by a scheduled process |
| LiteCheck | (confirm category) | Connected | Category unconfirmed. Label "Operations" and flag in `DECISIONS.md` |
| GMTransport | (confirm category) | Connected | Category unconfirmed. Label "Operations" and flag in `DECISIONS.md` |
| DOE (eia) | Public data | Connected | Diesel price benchmarks |
| FMCSA | Public data | Connected | Carrier safety and compliance data |
| DAT | Freight market rates | Connected | Market rate benchmarks by lane |
| WEX | Fuel cards | Connected | Fuel transactions |
| PrePass | Tolls and bypass | Connected | Toll and weigh-station activity |
| CONTPAQ i | Accounting and payroll (Mexico) | Connected, sensitive | Payroll report lands in a local HR table. Mark as restricted |
| BorderConnect | Customs eManifest | Write-restricted | Pepe's slide flags this as "Destructive API - Check Process". Read only in the prototype; writes go to approvals |
| On-prem SQL | Database | Connected, on-premises | Target of the Xpert Fuel sync |
| Argus TPS | Requested | Not connected | New request |
| Ryder LMS | Requested | Not connected | New request |
| Cargado | Requested | Not connected | New request |
| hotelengine | Requested | Not connected | Slide notes "OMNI API (Hotel Engine not available)" |

Status badge set: `Connected`, `Via McLeod`, `Upgrade in January`, `Write-restricted`, `Sensitive`, `Requested`, `Proposed`. A node can carry two badges.

The slide also shows four AI clients (Claude, ChatGPT, Perplexity, Grok) each with Microsoft 365 and other office tools. **Do not model these.** The prototype shows one brain. If a short note helps, add a line on the System Map: "Today: four separate AI clients connect to one server. Proposed: one governed gateway."

---

## 7. Simulated tool layer

This is the architecture that must survive into the real build.

### 7.1 Principles

- UI code never imports mock data directly. It calls **tools** through a **registry**.
- Every tool has a typed input, a typed output, a system, an access mode, and a sensitivity level.
- The registry has two adapter slots per tool: `mock` and `live`. Only `mock` is implemented. `live` throws `NotImplementedError` with a helpful message.
- Every call returns a `ToolResult` envelope and writes an audit event.
- Permission checks happen in the registry, not in the UI.

### 7.2 Types

```ts
// lib/tools/types.ts
export type SystemId =
  | "samsara" | "mcleod" | "tmt" | "pcmiler" | "xpertfuel" | "litecheck"
  | "gmtransport" | "eia" | "fmcsa" | "dat" | "wex" | "prepass"
  | "contpaqi" | "borderconnect" | "onprem_sql";

export type AccessMode = "read" | "write";
export type Sensitivity = "normal" | "restricted";   // restricted = payroll, customs
export type Role = "ceo" | "vp_operations";

export interface ToolDefinition<I, O> {
  id: string;                    // "samsara.getVehicleLocations"
  system: SystemId;
  label: string;                 // human readable
  description: string;           // must include the word "simulated"
  access: AccessMode;
  sensitivity: Sensitivity;
  allowedRoles: Role[];
  requiresApproval: boolean;     // true for every write
  mock: (input: I, ctx: ToolContext) => Promise<O>;
  live?: (input: I, ctx: ToolContext) => Promise<O>;
}

export interface ToolContext {
  role: Role;
  actor: string;                 // agent id or "user"
  now: Date;                     // fixed demo clock
  rng: () => number;             // seeded
}

export type ToolStatus = "ok" | "denied" | "queued_for_approval" | "degraded" | "error";

export interface ToolResult<O> {
  callId: string;
  toolId: string;
  system: SystemId;
  args: unknown;
  status: ToolStatus;
  data?: O;
  message?: string;              // reason for denied / degraded / error
  latencyMs: number;
  simulated: true;
  at: string;                    // ISO time
}
```

### 7.3 Registry behavior

```ts
// lib/tools/registry.ts
callTool<I, O>(toolId: string, input: I, ctx: ToolContext): Promise<ToolResult<O>>
```

1. Look up the tool. Unknown id returns `error`.
2. If `ctx.role` is not in `allowedRoles`, return `denied` with a plain-language reason. Write an audit event.
3. If `access === "write"`, never run it. Create an approval request and return `queued_for_approval`.
4. If the system is flagged degraded in `config.systems`, return `degraded` with the reason (use this for one TMT call: "Upgrade scheduled for January. Tire history limited to 90 days.").
5. Otherwise run `mock`, wait a seeded latency of 300 to 900 ms, return `ok`.
6. Always append to the audit log.

`ADAPTER=mock|live` env var selects the adapter. Only `mock` works. Document this in the README as the swap point.

### 7.4 Tool catalog (minimum set)

| Tool id | Access | Sensitivity | Roles | Returns |
|---|---|---|---|---|
| `samsara.getVehicleLocations` | read | normal | both | units with city, state, speed, last ping |
| `samsara.getDriverSafetyScores` | read | normal | both | score, harsh events, idle % per driver |
| `mcleod.getLoads` | read | normal | both | loads by date range, lane, status |
| `mcleod.getLaneSummary` | read | normal | both | loaded miles, empty miles, revenue per lane |
| `mcleod.getDriverAvailability` | read | normal | both | capacity by hub and week |
| `mcleod.getDemandForecast` | read | normal | both | contracted loads by hub and week |
| `pcmiler.getRouteMiles` | read | normal | both | practical miles between two points |
| `xpertfuel.getFuelPlanCompliance` | read | normal | both | compliance % by driver |
| `tmt.getWorkOrders` | read | normal | both | open work orders, units out of service |
| `tmt.getTireHistory` | read | normal | both | tire installs and wear (degraded today) |
| `dat.getMarketRates` | read | normal | both | market rate per mile by lane |
| `wex.getFuelTransactions` | read | normal | both | fuel purchases by card |
| `prepass.getTollActivity` | read | normal | both | tolls by unit |
| `eia.getDieselPrice` | read | normal | both | weekly diesel by region |
| `fmcsa.getCarrierSnapshot` | read | normal | both | inspection and safety summary |
| `contpaqi.getPayrollSummary` | read | restricted | ceo only | aggregate payroll by department, never per person |
| `borderconnect.getManifestStatus` | read | restricted | both | manifest status by load |
| `borderconnect.submitManifest` | write | restricted | both | always queued for approval |
| `mcleod.proposeRateChange` | write | normal | both | always queued for approval |
| `mcleod.reassignLoad` | write | normal | both | always queued for approval |

Add tools if the scenario needs them. Keep the catalog in one file with one definition per tool.

---

## 8. Data model and generation

### 8.1 Entities

```ts
Hub        { id, name, state }
Truck      { id, unit, hubId, status: "loaded"|"empty"|"at_hub"|"in_shop", location, driverId }
Driver     { id, name, hubId, hoursRemaining, safetyScore }
Customer   { id, name, tier: "premium"|"standard" }
Lane       { id, originHubId, destination, practicalMiles, contractRatePerMile, marketRatePerMile }
Load       { id, laneId, customerId, truckId, pickupAt, deliverAt, status, loadedMiles, emptyMiles, onTime }
FuelTxn    { id, truckId, cardId, gallons, pricePerGallon, location, at }
WorkOrder  { id, truckId, type, openedAt, status, estCost }
Exception  { id, directorSlug, severity, title, summary, kpi, systems[], traceId, createdAt }
Approval   { id, title, agentId, toolId, args, rationale, risk, traceId, status, decidedBy?, decidedAt? }
AuditEvent { id, at, actor, role, action, system?, toolId?, result, simulated: true, traceId? }
Trace      { id, trigger, role, calls: ToolResult[], reasoning: string, answer: string }
```

### 8.2 KPI definitions

Put these in `lib/kpi/` as pure functions with unit tests. They are the seed of the real metric layer.

| KPI | Formula |
|---|---|
| Deadhead % | empty miles / (loaded miles + empty miles) |
| Cost per mile | total operating cost / total miles |
| Workforce 105 | available driver capacity (loads) / contracted demand (loads), per week |
| Rate index | contract rate per mile / market rate per mile x 100 |
| On-time % | loads delivered on time / loads delivered |

### 8.3 Demo clock

Fix "now" to a configurable date, default **Wednesday, January 20, 2027, 6:00 AM Eastern**. Everything renders relative to it. This puts the demo after the January upgrades are due, which makes the "what changes in January" toggle meaningful.

### 8.4 Generated names

- Drivers: generic first name plus last initial ("Marco R.").
- Customers: obviously fictional ("Northfield Appliance Co.", "Great Lakes Auto Components").
- Units: four-digit numbers. Unit **4417** must exist, be assigned to the Detroit hub, and be currently loaded (section 9, intent 1).
- Lanes: origin is a configured hub. Destinations are other hubs plus two generic cross-border entries labeled "Mexico crossing A" and "Mexico crossing B". Do not invent specific border cities.

### 8.5 The seeded storyline

Random-looking but deliberately shaped. These five threads must be present in the data so every screen tells the same story.

1. **Deadhead spike at Detroit.** Fleet deadhead is 5.4% this week against a 5.0% target. Detroit is at 8.1%. Root cause in the data: one customer moved pickup days, leaving three outbound lanes returning empty on Thursdays. Estimated cost: compute it from empty miles x $1.98.
2. **Underpriced premium lanes.** Six lanes have on-time above 98% and a rate index below 92. Repricing them to market is worth a computed annual figure. This is the "premium carrier, low-cost pricing" story.
3. **Workforce 105 shortfall.** Next week projects to 101% at Columbus, against 105%. Drivers: four drivers on time off, three trucks in the shop.
4. **Fuel anomaly.** One WEX card shows two fills 40 minutes apart at different locations. Flagged, not accused. Wording: "worth a look".
5. **Cost per mile drift.** Month to date is $2.03 vs. the $1.98 baseline. Diesel is up (eia) and Detroit's empty miles are the second driver.

**Seeded approvals:**

1. Propose rate change on two of the underpriced lanes (`mcleod.proposeRateChange`).
2. Reassign two Thursday loads to cut Detroit empty miles (`mcleod.reassignLoad`).
3. Submit an eManifest for a cross-border load (`borderconnect.submitManifest`), risk level high.
4. Put the flagged fuel card on review (represented as a generic approval, no tool).

**Seeded missing-data requests:**

1. "I cannot compute tire cost per mile beyond 90 days. TMT history is limited until the January upgrade."
2. "Detention time is not captured anywhere I can read. Who records it?"
3. "Argus TPS is not connected. I cannot include it in lane profitability."

---

## 9. Ask the Brain: scripted agent

No LLM by default. A deterministic intent router matches the question, runs a scripted plan of real registry calls, and composes the answer from the returned data with templates. Because the answers are built from the same generated data as the dashboards, numbers always agree.

### 9.1 Behavior

1. User submits a question (typed or chip).
2. Router scores it against intents by keywords and patterns. Best match above threshold wins. Otherwise fallback.
3. UI shows a "thinking" state, then streams tool-call chips one at a time as each registry call resolves (real awaited promises with the simulated latency).
4. The answer streams in word by word.
5. A "Show work" link opens the trace drawer.
6. Everything is written to the audit log.

### 9.2 Intents

| # | Example phrasing | Tool plan | What the answer must do |
|---|---|---|---|
| 1 | "Where is truck 4417?" | `samsara.getVehicleLocations`, `mcleod.getLoads` | Location, current load, customer, ETA. Pepe cited this exact use on the call. Accept any unit number |
| 2 | "Why is deadhead up this week?" | `mcleod.getLaneSummary`, `mcleod.getLoads`, `pcmiler.getRouteMiles` | Name Detroit, the three lanes, the cause, the cost, and the pending approval |
| 3 | "Which lanes are underpriced?" | `mcleod.getLaneSummary`, `dat.getMarketRates` | List the six lanes with rate index and on-time, and the annual value of repricing |
| 4 | "Will we hit Workforce 105 next week?" | `mcleod.getDriverAvailability`, `mcleod.getDemandForecast`, `tmt.getWorkOrders` | No at Columbus, 101%, why, and what would close the gap |
| 5 | "What is driving cost per mile?" | `mcleod.getLaneSummary`, `wex.getFuelTransactions`, `eia.getDieselPrice`, `tmt.getWorkOrders` | $2.03 vs. $1.98, ranked drivers |
| 6 | "Show me driver payroll" | `contpaqi.getPayrollSummary` | As `vp_operations`: denied, with the reason and who can see it. As `ceo`: department totals only, never individuals |
| 7 | "File the eManifest for load L-20417" | `borderconnect.getManifestStatus`, `borderconnect.submitManifest` | Does not file. Explains that it drafted the request and put it in approvals, with a link |
| 8 | "What changes when the McLeod and TMT upgrades land?" | none (reads config) | Lists what is gated today and what opens up. Links to the System Map toggle |
| 9 | "Any fuel card problems?" | `wex.getFuelTransactions`, `samsara.getVehicleLocations` | The anomaly, stated carefully |
| 10 | "What do you need from me?" | reads approvals + missing-data requests | The decision list |

**Fallback:** "I do not have a scripted answer for that in this prototype. Here is what I can show you:" followed by the suggestion chips. Never invent an answer.

### 9.3 Optional live-LLM mode (stretch, off by default)

If `ANTHROPIC_API_KEY` is set and `LLM_MODE=live`, route unmatched questions to a model with the tool catalog exposed as tools that still hit the mock registry. Keep the scripted intents as the primary path. Do not build this until everything in section 14 passes.

---

## 10. Roles and permissions

Top-bar role switcher with two roles:

| Role | Sees | Cannot see |
|---|---|---|
| **CEO** (default) | Everything. Payroll as department totals | Individual payroll |
| **VP Operations** | Operations director, System Map, own exceptions, own approvals | Finance director detail, any payroll tool, approvals owned by other directors |

Switching role:

- Re-renders navigation and filters lists.
- Shows a toast: "Viewing as VP Operations."
- Writes an audit event.

A denied request renders as a calm inline card, not an error: what was asked, why it was not allowed, who can approve access.

---

## 11. Design direction

- **Tone:** a calm operations console for an owner, not a hacker dashboard. Dense, legible, serious.
- **Palette:** neutral slate base, one accent color, and status colors used only for status (green on target, amber watch, red off target). Never rely on color alone: pair it with an icon or label.
- **Type:** Inter or system sans. Tabular numerals for every number.
- **Light theme by default**, dark theme available. Projected demos read better in light.
- **Numbers:** always show the target next to the value. A number with no target is noise.
- **Copy:** plain English, short sentences, no jargon. Write as if the reader runs a trucking company and does not care how the software works.
- **Empty and loading states:** skeletons, never spinners on a blank page.
- **Stretch:** an EN / ES language toggle for navigation and the CEO Brief. Structure copy in a dictionary file from the start so this is cheap to add.

---

## 12. Guided demo mode

A "Start demo" button launches a stepper overlay that walks the five-minute story. Each step highlights one element and shows one or two sentences of narration. "Next" navigates automatically.

| Step | Where | The point |
|---|---|---|
| 1 | CEO Brief, morning card | "This is what you open at 6 a.m. Nobody built this report." |
| 2 | KPI row | "Your numbers, against your targets." |
| 3 | Deadhead exception, Explain | "It found the problem, and it shows its work." Trace drawer opens |
| 4 | Operations Director, deadhead tab | "This is what your VP sees. Same number, more depth." |
| 5 | Ask: "Which lanes are underpriced?" | "Your premium pricing goal, lane by lane." |
| 6 | Approvals | "It recommends. A person decides. Nothing is sent without you." |
| 7 | Role switch to VP, ask for payroll | "The same brain answers differently depending on who asks." |
| 8 | System Map, January toggle | "What is connected today, what opens in January, and the two layers we would add." |
| 9 | Missing data requests | "It tells you what it does not know." |

Demo mode must be resettable: a "Reset demo" action restores seeded approvals, clears session audit events, and returns to the CEO role.

---

## 13. Deployment

- Deploy to Vercel. `main` deploys to production.
- **Passcode gate:** middleware that checks a cookie set by a single-field passcode page. Passcode comes from `DEMO_PASSCODE`. This is a courtesy gate for a simulated demo, not security.
- `robots.txt` disallow all, `noindex` meta.
- Env vars: `DEMO_PASSCODE`, `ADAPTER=mock`, `NEXT_PUBLIC_COMPANY_NAME`, `DEMO_NOW`, optional `LLM_MODE`, `ANTHROPIC_API_KEY`.
- No secrets, no client data, no vendor credentials in the repo. Ever.

---

## 14. Acceptance criteria

The prototype is done when every item is true.

**Honesty**
- [ ] The simulated-data banner is visible on every route.
- [ ] Every trace call shows a `SIMULATED` tag.
- [ ] No third-party logos appear anywhere.
- [ ] No system is shown as connected unless section 6 says so.

**Consistency**
- [ ] The deadhead value on the CEO Brief, the Operations page, and in the chat answer is the same number, computed by the same function.
- [ ] Reloading the page produces identical data (fixed seed).
- [ ] All five storyline threads are discoverable from the CEO Brief.

**Tool layer**
- [ ] No component imports generators directly. All data arrives through `callTool` or selectors built on it.
- [ ] Every write tool returns `queued_for_approval` and creates an approval.
- [ ] `contpaqi.getPayrollSummary` returns `denied` for `vp_operations`.
- [ ] One TMT call returns `degraded` with its reason.
- [ ] Every call appears in the audit log.
- [ ] Setting `ADAPTER=live` fails loudly with a message naming the tool that needs a live adapter.

**Experience**
- [ ] All ten intents return a correct, data-backed answer with a working trace.
- [ ] Unmatched questions get the fallback, never an invented answer.
- [ ] Approve and Reject work, update the queue, and write audit events.
- [ ] Role switching changes navigation, lists, and answers.
- [ ] Guided demo runs start to finish without a dead end, and Reset works.
- [ ] System Map nodes are clickable and the January toggle changes statuses.

**Quality**
- [ ] `pnpm build` passes with zero TypeScript errors.
- [ ] Vitest covers every KPI function and the registry's permission, write, and degraded paths.
- [ ] One Playwright test walks the guided demo.
- [ ] Usable at 1440px and not broken at 1024px.
- [ ] Keyboard focus is visible and the trace drawer traps focus correctly.

---

## 15. Build order

Work in this order. Commit at the end of each milestone. Do not start a milestone until the previous one's checks pass.

| # | Milestone | Done when |
|---|---|---|
| 1 | **Scaffold.** Next.js, Tailwind, shadcn/ui, layout shell, sidebar, banner, config file, passcode gate | App runs, all routes exist as stubs |
| 2 | **Data and KPIs.** Entities, seeded generators, storyline shaping, KPI functions, unit tests | Tests pass and the storyline numbers appear in a debug route |
| 3 | **Tool layer.** Types, registry, catalog, audit store, approvals store | Registry tests pass for ok, denied, queued, degraded |
| 4 | **Trace drawer and audit log** | Any tool call can be opened and inspected |
| 5 | **CEO Brief** | All six sections render from tool calls |
| 6 | **Operations Director** | All tabs, lane table, fleet snapshot |
| 7 | **Ask the Brain** | Ten intents plus fallback, streaming, traces |
| 8 | **Approvals and roles** | Queue works, role switch changes everything it should |
| 9 | **System Map** | Graph, panels, toggles |
| 10 | **Director previews** | Five preview pages |
| 11 | **Guided demo and reset** | Full run with no dead ends |
| 12 | **Polish, Playwright, deploy** | Section 14 fully checked |

### Suggested file structure

```
app/
  (app)/layout.tsx
  (app)/page.tsx                    # CEO Brief
  (app)/directors/page.tsx
  (app)/directors/[slug]/page.tsx
  (app)/systems/page.tsx
  (app)/approvals/page.tsx
  (app)/audit/page.tsx
  (app)/ask/page.tsx
  gate/page.tsx
components/
  brief/  directors/  systems/  approvals/  audit/  ask/
  trace/TraceDrawer.tsx
  shared/KpiTile.tsx  ExceptionRow.tsx  SystemChip.tsx  StatusBadge.tsx  SimulatedBanner.tsx
lib/
  config.ts                         # company, fleet, hubs, directors, systems, demo clock
  data/                             # generators, storyline.ts, seed.ts
  kpi/                              # pure functions + tests
  tools/                            # types.ts, registry.ts, catalog/*.ts
  agents/                           # intents.ts, router.ts, plans/*.ts, compose.ts
  store/                            # role, approvals, audit, demo
  i18n/                             # en.ts (es.ts stretch)
tests/
  kpi.test.ts  registry.test.ts  demo.spec.ts
DECISIONS.md
README.md
CLAUDE.md
```

---

## 16. Open questions (do not block on these)

Build with the defaults. Each lives in `lib/config.ts` so Gregory can change it in one place.

1. Company name for the top bar.
2. Hub names and spellings.
3. Fleet and driver counts.
4. Department names Pepe actually uses.
5. What LiteCheck and GMTransport do in his operation.
6. Whether the demo should default to English or Spanish.

Only stop and ask if: a dependency in section 4 cannot be installed, or a requirement in section 3 conflicts with another requirement.

---

## 17. `CLAUDE.md` to place in the repo root

```md
# Transportation Brain prototype

A clickable prototype with fully simulated data. Read `HANDOFF.md` first.

## Rules
- All data is simulated. Never add real API calls, real credentials, real company data, or real people's names.
- UI never imports generators. Data flows through `lib/tools/registry.ts`.
- Write tools never execute. They create approval requests.
- No third-party logos.
- KPI math lives only in `lib/kpi/` and is unit tested.
- Unconfirmed facts live in `lib/config.ts`.
- Log every judgment call in `DECISIONS.md`.

## Commands
- `pnpm dev`, `pnpm build`, `pnpm test`, `pnpm test:e2e`

## Definition of done
Section 14 of `HANDOFF.md`, every box checked.
```

---

## 18. Kickoff prompt for Claude Code

Save this file in the new repo as `HANDOFF.md`, then paste the following:

```
Read HANDOFF.md in full before doing anything.

Build the prototype it describes, following the build order in section 15.
Create CLAUDE.md from section 17 first.

Working rules:
- Do not ask me questions unless section 16 says to stop. Decide, proceed, and log the decision in DECISIONS.md.
- After each milestone: run the build and tests, fix what fails, commit with a clear message, then continue.
- Treat section 3 (honesty rules) and section 7 (tool layer) as hard constraints.
- When all of section 14 is checked, give me: the local run command, a list of decisions you made, and anything in section 14 you could not satisfy and why.

Start with milestone 1.
```
