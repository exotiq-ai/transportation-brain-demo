# Transportation Brain (prototype)

A clickable prototype of an AI "brain of the operation" for a trucking company owner and one department head. It is a sales and alignment asset, not the product.

**All data is simulated.** There are no real API calls, no real company data, and no real people in this repo. Customer, driver, and lane names are invented, and any match with a real business is coincidental.

Read `HANDOFF.md` for the full spec and `DECISIONS.md` for every judgment call made while building it.

## Run it

```bash
pnpm install
pnpm dev
```

Open http://localhost:3000. In local development the passcode gate is off unless `DEMO_PASSCODE` is set.

```bash
pnpm build        # production build, zero TypeScript errors
pnpm test         # Vitest: KPI math, tool registry, storyline, agents, architecture guards
pnpm test:e2e     # Playwright: builds, starts the app, walks the guided demo
```

If Playwright cannot find a browser, run `pnpm exec playwright install chromium`, or point `PW_CHROMIUM` at a Chromium binary.

## Environment variables

| Name | Purpose |
|---|---|
| `DEMO_PASSCODE` | Passcode for the gate page. **Required in production.** With no passcode a production deploy shows a notice instead of the app. |
| `ADAPTER` | `mock` (default) or `live`. Only `mock` works. |
| `NEXT_PUBLIC_COMPANY_NAME` | Top-bar company name. Defaults to "Your Company". |
| `DEMO_NOW` | Demo clock. Defaults to Wednesday, January 20, 2027, 6:00 AM Eastern. |
| `LLM_MODE`, `ANTHROPIC_API_KEY` | Reserved for the optional live-LLM stretch. Not built. Unused. |

See `.env.example`.

## Where things live

| Path | What |
|---|---|
| `lib/config.ts` | Every unconfirmed fact: company name, fleet size, hubs, directors, system inventory, targets, demo clock. Change them here and nowhere else. |
| `lib/kpi/` | KPI definitions as pure functions. The only place KPI math lives. |
| `lib/tools/` | The tool layer: `types.ts`, `registry.ts`, `catalog.ts`. |
| `lib/data/` | Seeded generators and the storyline. Only the tool catalog may import this. |
| `lib/agents/` | Scripted intents, the router, the plans, and the overnight run. |
| `lib/selectors.ts` | View models for dashboards, built on `callTool`. |
| `lib/store/` | Zustand stores: session, approvals, audit log. |
| `components/`, `app/` | UI. Never imports `lib/data`. A test enforces this. |

## The swap point: mock to live

Every read and write goes through `callTool` in `lib/tools/registry.ts`. Each tool in `lib/tools/catalog.ts` has a `mock` function and an optional `live` function.

To connect a real system:

1. Add a `live` function to the tool in `lib/tools/catalog.ts`. It must return the same output type as the `mock`.
2. Set `ADAPTER=live`.

No UI code changes. Permission checks, the approval queue, degraded states, and the audit log all sit in the registry and apply to both adapters.

With `ADAPTER=live` and no `live` function, the app stops with an error that names the tool, for example: `Tool "mcleod.getLoads" needs a live adapter.` That is deliberate.

Two things to know before a real build:

- The registry runs in the browser in this prototype, because there is no backend. A live adapter that holds credentials must run on the server. Move `callTool` behind a server route at that point. The tool contract does not change.
- Write tools never execute, in either adapter. They create approval requests. Executing an approved write is not built.

## How the screens get their data

1. On load, a seeded "overnight run" (`lib/agents/overnight.ts`) has each agent call tools through the registry.
2. What the agents find becomes the exceptions, the four seeded approvals, the missing-data requests, and the morning brief. Nothing on the CEO Brief is typed in by hand.
3. Dashboards load through `lib/selectors.ts`, which calls the same tools and the same KPI functions. That is why deadhead reads 5.4% on the CEO Brief, on the Operations page, and in a chat answer.
4. Ask the Brain routes a question to one of ten scripted plans. No LLM is called. Unmatched questions get a fallback, never an invented answer.

`/debug` (not in the navigation) shows the storyline numbers as computed.

## Deploying

Target is Vercel, `main` to production. Set `DEMO_PASSCODE` in the project's environment variables first. `robots.txt` disallows everything and pages carry `noindex`.

This repo has not been deployed. See `DECISIONS.md`.
