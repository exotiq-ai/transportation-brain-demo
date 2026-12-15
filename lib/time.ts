import { config } from "@/lib/config";

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

const tz = config.clock.timeZone;
const offsetMs = config.clock.utcOffsetMinutes * 60_000;

/** The fixed demo instant. */
export const DEMO_NOW = new Date(config.clock.now);

/** Midnight (demo time zone) of the demo day, as epoch ms. */
export const TODAY0 = Math.floor((DEMO_NOW.getTime() + offsetMs) / DAY) * DAY - offsetMs;

/** Epoch ms at the start of day index d. d = 0 is the demo day, d = -1 is yesterday. */
export const dayStart = (d: number) => TODAY0 + d * DAY;
export const dayIndexOf = (ms: number) => Math.floor((ms - TODAY0) / DAY);
/** 0 = Sunday. */
export const dayOfWeek = (d: number) => {
  const base = new Date(TODAY0 - offsetMs).getUTCDay();
  return (((base + d) % 7) + 7) % 7;
};

/** Trailing 7-day windows. k = 0 is "this week": the 7 days ending yesterday. */
export const weekRange = (k: number) => ({ fromDay: -7 * (k + 1), toDay: -7 * k - 1 });
export const weekOfDay = (d: number) => Math.floor((-d - 1) / 7);

/** Days since the first of the demo month, e.g. Jan 20 -> 19 full days month to date. */
export function monthToDate() {
  const local = new Date(TODAY0 - offsetMs);
  const dom = local.getUTCDate();
  const prevMonthDays = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 0)).getUTCDate();
  return {
    mtd: { fromDay: -(dom - 1), toDay: -1 },
    lastMonth: { fromDay: -(dom - 1) - prevMonthDays, toDay: -dom },
  };
}

/** Calendar weeks (Monday start). offset 0 = the week containing the demo day, 1 = next week. */
export function calendarWeekStartDay(offset: number) {
  const dow = dayOfWeek(0); // 0 Sun
  const sinceMonday = (dow + 6) % 7;
  return -sinceMonday + offset * 7;
}

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: tz, ...opts });
const fDate = fmt({ month: "short", day: "numeric" });
const fTime = fmt({ hour: "numeric", minute: "2-digit" });
const fDateTime = fmt({ month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const fLong = fmt({ weekday: "long", month: "long", day: "numeric", year: "numeric" });
const fWeekday = fmt({ weekday: "long" });
const fTimeSec = fmt({ hour: "numeric", minute: "2-digit", second: "2-digit" });

type D = Date | number | string;
const d = (x: D) => (x instanceof Date ? x : new Date(x));
export const formatDate = (x: D) => fDate.format(d(x));
export const formatTime = (x: D) => fTime.format(d(x));
export const formatTimeSec = (x: D) => fTimeSec.format(d(x));
export const formatDateTime = (x: D) => fDateTime.format(d(x));
export const formatLongDate = (x: D) => fLong.format(d(x));
export const formatWeekday = (x: D) => fWeekday.format(d(x));
export const dayLabel = (dIdx: number) => formatDate(dayStart(dIdx) + 12 * HOUR);
export const iso = (ms: number) => new Date(ms).toISOString();

/** "2027-01-19" style date (demo time zone) <-> day index. */
export function dayToDateStr(dIdx: number): string {
  return new Date(dayStart(dIdx) + config.clock.utcOffsetMinutes * 60_000).toISOString().slice(0, 10);
}
export function dateStrToDay(s: string): number {
  const ms = Date.parse(`${s}T00:00:00Z`) - config.clock.utcOffsetMinutes * 60_000;
  return dayIndexOf(ms);
}
