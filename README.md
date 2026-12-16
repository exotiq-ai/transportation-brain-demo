# TruckingOS · Transportation Brain

A clickable simulation for a contract carrier’s CEO and VP Operations. It starts at 6 AM Eastern on Wednesday, January 20, 2027. The scenario uses 420 tractors, 460 drivers, six dispatch hubs and ten North American gateway pairs. The business model annualizes four weeks of simulated deliveries to roughly $100 million in linehaul sales. Driver names, loads, customers, location history, performance and transactions are synthetic. The operating targets come from the discovery brief. Fleet size, departments, dates and hub geography are illustrative.

Read the [baseline review and presentation guide](DEMO_REVIEW.md), [original handoff](HANDOFF.md) and [decision log](DECISIONS.md). Open the [live Netlify demo](https://transportation-brain-preview.netlify.app/) or compare it with the [original preview](https://6b20bdd775ff03363949c389--transportation-brain-preview.netlify.app/).

## On a phone

Open the [preview](https://transportation-brain-preview.netlify.app/) in Safari or Chrome. Use **Add to Home Screen** for a standalone window where supported. The hosted version needs a network connection.

- **Brief**, **Fleet**, **Ask** and **Approvals** are on the bottom bar. **More** opens the departments, system map, weekly review and theme controls. The menu follows the current role.
- In **Fleet**, drag to pan, pinch to zoom and tap a tractor. Tap the directory heading or drag the handle up for the full list. Use the expand button on the map for a full-screen view.
- In **Approvals**, open a request, inspect the records, then approve, reject or request changes. The pending count and audit log reflect the decision.
- Tap **Tour** to start the walkthrough. Tap the step title to collapse its instructions.

## Present

- Open **System Map → Architecture → Dec 10** for the current diagram. **What changed** compares it with November 20. The green group contains 11 entries reported in production. The diagram describes access at the carrier. Every application read, decision and audit entry here is simulated.
- Select **Trace a decision** to review Columbus capacity, then **Open capacity plan → Auto-balance → Queue for approval → Evidence**. The demo reconciles McLeod capacity and demand with TMT holds and Samsara status. An assumed early release always needs confirmation from Maintenance.
- **Proposed OS** follows the planned internal service path. **Source explorer** separates restricted, indirect, unavailable, planned, requested and omitted sources. The older January scenario is under **Nov 20**.

- Start at **CEO Brief**. Two decisions link directly to their supporting records. **Overnight report** shows all six findings and who owns them. Change roles to compare what belongs in Operations. Recorded decisions drop off the brief.
- Select a unit in **Fleet map**, then open its photo. The same illustration travels with it in full screen and on the wall. The simulation reuses six tractor types. The unit number identifies the asset.
- **Approvals** opens a spreadsheet on desktop. Select a range with the mouse or Shift and the arrow keys. Copy with Ctrl/Cmd+C and review a row with Enter. Cards are the initial phone view. Open a filing to compare the driver, tractor, load and crossing.
- In **Architecture** use **Full screen**, drag to pan, zoom or trace the fuel path. Fit restores the overview. On phones, use the two menus to follow one branch or select **Whole map**.
- **Settings → Data maintenance** holds outstanding questions and their owners.

Open the exported **TruckingOS.html** in a modern desktop browser. It contains the interface, fonts, sample data and map. No account, server or network is needed. This file has no access gate. The default export contains synthetic data and a redrawn map.

- Choose **Start demo** for a 15-step walkthrough. **Reset** restores the seeded morning and four original approval requests.
- From **Fleet map**, select unit 4417 or choose **Wall mode** on a large screen. Click any story to inspect the related work. The timeline covers three hours either side of dispatch. Switch layers to see deadhead, next week’s staffing or service by hub.
- From **CEO Brief → Business**, compare sales with estimated contribution and drill into customer lanes. Use **Pricing & revenue** to change rates and retained volume.
- In **Operations**, review Thursday’s unfilled returns and try **Auto-balance** in Workforce 105. Review who gives up capacity and what depends on the shop.
- Use **⌘K** or **Ctrl+K** for Ask the Brain. Try “Where is truck 4417?”, “Can repricing hit our revenue goal?” and “Which border loads need a filing?” The 15 plans are scripted. Unsupported questions get a fallback.
- Switch to **VP Operations** to see the filtered brief, weekly review and approvals. Ask for payroll and inspect the denial.
- In **System Map**, inspect a source and run a sample read. In **Weekly review**, assign a missing input, set a date and download a printable meeting brief before leaving.

A reload resets the current browser session. A downloaded brief is a separate, portable copy that includes the current role’s meeting notes. Nothing in the application sends messages, submits filings, contacts source systems or executes an approved change.

## Run or rebuild

Use Node 22 and pnpm 10. The table, chart and map views use the same underlying seed and tools in both builds.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:3000](http://localhost:3000). To build a fresh single-file copy run `pnpm portable`. The output lives at `output/TruckingOS.html`. The portable entry point in `scripts/portable` replaces Next routing with fragment URLs, uses production styles and includes the local map. No environment file is bundled.

An explicitly private local export can include unredacted reference drawings. Pass the paths in `PRIVATE_DECEMBER_PNG` and `PRIVATE_NOVEMBER_PNG` only to `node scripts/portable/build.mjs`. The Original button then opens the selected drawing. Never distribute a private export publicly or commit the original images. The hosted build receives neither image.

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm test:e2e
```

The browser suite builds and runs the gated app on port 3210. If Chromium is missing, use `pnpm exec playwright install chromium` or set `PW_CHROMIUM` to a Chromium executable. Stop the development server before a production build since both write to `.next`.

## Server settings

| Variable | Behavior |
| --- | --- |
| `DEMO_PASSCODE` | Courtesy gate. Without a passcode the development server opens and a production build displays the gate configuration page. |
| `DEMO_OPEN` | An explicit `true` bypasses the gate. For local presentations bind the server to 127.0.0.1. |
| `ADAPTER` | Defaults to `mock`. No live adapters exist. Setting `live` raises an error naming the missing adapter. |
| `NEXT_PUBLIC_COMPANY_NAME` | Optional display name. An unconfirmed company uses the generic prototype identity. |
| `DEMO_NOW` | Optional build-time override. Scenario dates and weekly comparisons are designed around the default Wednesday. |

The Netlify project uses a manual deploy from the repository root. A GitHub push alone does not publish a build. The project uses Node 22, pnpm and the Netlify Next.js plugin specified in `netlify.toml`. The passcode and browser role switcher are demonstration controls. Never put live credentials or private production data into this client.

## Code map

| Location | Responsibility |
| --- | --- |
| `lib/config.ts` | Scenario, targets, roles, departments and system inventory |
| `lib/data/` | Deterministic generators and story events, accessed only by the tool catalog |
| `lib/tools/` | Record contracts, mock adapters, role checks, degraded results and proposed changes |
| `lib/agents/` | Overnight run, scripted questions, decisions and source probes |
| `lib/kpi/` | Dispatch, business, pricing, department and fleet calculations |
| `lib/selectors.ts`, `lib/fleet.ts`, `lib/business.ts`, `lib/departmentSelectors.ts` | Role-scoped view models built from tool calls |
| `lib/store/`, `lib/review*.ts` | Session, audit, approvals, agenda, follow-ups and print export |
| [lib/geo](lib/geo/README.md), `components/fleet/` | Local cartography, playback, hub layers, flight transitions and the dispatch wall |
| `components/`, `app/` | Shared interface, role-specific views and Next routes. `/debug` provides a CEO-only scenario check. |

## Moving toward a pilot

Keep the tool contracts. Put authentication, authorization, access to real systems, audit storage and proposal state on a server before introducing any sensitive data. Verify the data owner, freshness and semantics of each read against an actual weekly close. The [review](DEMO_REVIEW.md) outlines a read-only trial. No implementation of an approved external write is included.
