import { DEMO_NOW } from "@/lib/time";

// The demo clock starts at the fixed demo instant and ticks with real time,
// so events created during a session sort after the seeded overnight run.
let startedAt = Date.now();
export const sessionNow = () => new Date(DEMO_NOW.getTime() + (Date.now() - startedAt));
export const resetClock = () => { startedAt = Date.now(); };
