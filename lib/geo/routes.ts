import { config } from "@/lib/config";
import corridors from "./corridors.json";
import places from "./places.json";

export type Point = [number, number];
export type Track = { points: Point[]; distance: number[]; length: number };
export const project = (lon: number, lat: number): Point => [(lon + 84) * 1000, (39 - lat) * 1280];
export const cities = places as [string, number, number, number, string][];
export const basePoints = new Map(config.hubs.map((h) => [h.id, project(h.lon, h.lat)]));
const network = corridors as unknown as Record<string, Point[]>;
const tracks = new Map<string, Track>();

// Generalized, local Natural Earth corridors. No routing service or tile keys.
// Keep screen and simulated GPS positions on exactly the same timeline.
export function trackFor(from: string, to: string) {
  const key = from + ">" + to;
  const cached = tracks.get(key);
  if (cached) return cached;
  const first = basePoints.get(from)!;
  const last = basePoints.get(to);
  const road = network[key] ?? network[to + ">" + from]?.slice().reverse();
  const points = road ? [...road] : [first, last ?? first];
  points[0] = first;
  if (last) points[points.length - 1] = last;
  const distance = [0];
  for (let i = 1; i < points.length; i++) {
    distance.push(distance[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  const track = { points, distance, length: distance.at(-1)! };
  tracks.set(key, track);
  return track;
}

export function interpolate(track: Track, progress: number): { point: Point; angle: number } {
  const { points, distance, length } = track;
  const where = Math.min(1, Math.max(0, progress)) * length;
  let lo = 0,
    hi = distance.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (distance[mid] < where) lo = mid;
    else hi = mid;
  }
  const [x, y] = points[lo],
    dx = points[hi][0] - x,
    dy = points[hi][1] - y;
  const t = (where - distance[lo]) / (distance[hi] - distance[lo] || 1);
  return { point: [x + dx * t, y + dy * t], angle: Math.atan2(dy, dx) };
}

export function nearby([x, y]: Point) {
  let best = Infinity,
    place = "";
  for (const [name, cx, cy, , state] of cities) {
    const d = (x - cx) ** 2 + (y - cy) ** 2;
    if (d < best) {
      best = d;
      place = name + ", " + state;
    }
  }
  return "near " + place;
}

// Empty tractors are simulated returning to base from an adjacent hub.
export function returnTrip(unit: string, hubId: string) {
  const n = Number(unit);
  const others = config.hubs.filter((h) => h.id !== hubId);
  const start = others[n % others.length];
  const progress = 0.12 + ((n * 73) % 78) / 100;
  return { start, progress, track: trackFor(start.id, hubId) };
}
