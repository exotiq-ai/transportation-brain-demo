# Transportation Brain prototype

A clickable prototype with fully simulated data. Read `HANDOFF.md` first.

## Rules
- All data is simulated. Never add real API calls, real credentials, real company data, or real people's names.
- UI never imports generators. Data flows through `lib/tools/registry.ts`.
- Write tools never execute. They create approval requests.
- Use the locally bundled marks from the supplied diagram for system identification. Keep all images available offline.
- KPI math lives only in `lib/kpi/` and is unit tested.
- Unconfirmed facts live in `lib/config.ts`.
- Log every judgment call in `DECISIONS.md`.

## Commands
- `pnpm dev`, `pnpm build`, `pnpm test`, `pnpm test:e2e`

## Definition of done
Section 14 of `HANDOFF.md`, every box checked.
