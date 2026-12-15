import { config } from "@/lib/config";
import { basePoints, cities, project, interpolate, trackFor, type Point, type Track } from "@/lib/geo/routes";
import { position, signal, type FleetUnit, type Reading } from "@/lib/kpi/fleet";

export type Camera = { x: number; y: number; scale: number };
type LabelBox = { left: number; top: number; width: number; height: number };
export type Hit = { x: number; y: number; unit?: FleetUnit; hub?: string; gateway?: string; box?: LabelBox };

// Reserve space for values in geographic order. Adjacent midwestern hubs
// can be less than a line of text apart at the regional zoom level.
function metricLabel(x: number, y: number, width: number, w: number, h: number, west: boolean, used: LabelBox[]) {
  const height = 34;
  const leftSide = x > w - width - 12 || (west && x > width + 9);
  const left = Math.max(3, Math.min(w - width - 3, leftSide ? x - width - 11 : x + 11));
  const first = left < 153 ? 55 : 4;
  const last = Math.max(first, h - 70 - height);
  let top = Math.min(last, Math.max(first, y - height / 2));
  for (const other of used) {
    if (left + width + 3 < other.left || left > other.left + other.width + 3) continue;
    if (top < other.top + other.height + 4 && top + height + 4 > other.top) {
      top = other.top + other.height + 4;
    }
  }
  const box = { left, top, width, height };
  used.push(box);
  return box;
}
export type Layers = {
  routes: boolean;
  units: boolean;
  hubs: boolean;
  gateways: boolean;
  labels: boolean;
  roads: boolean;
};
export const initialLayers: Layers = {
  routes: true,
  units: true,
  hubs: true,
  gateways: true,
  labels: true,
  roads: true,
};
export const colors: Record<string, string> = {
  loaded: "#52e7ff",
  late: "#ff6754",
  empty: "#ffc358",
  at_hub: "#dbe5f5",
  in_shop: "#c7a6ff",
};
export type Ground = Record<"land" | "lake" | "state" | "city" | "road" | "river" | "interstate", Path2D>;
let geometry: Promise<Ground> | undefined;
export function getGround() {
  if (geometry) return geometry;
  const embedded = document.getElementById("offline-ground");
  const source = embedded
    ? Promise.resolve().then(() => JSON.parse(embedded.textContent!))
    : fetch("/network.json").then((res) => res.json());
  return (geometry = source
    .then((data) => {
      return Object.fromEntries(Object.entries(data).map(([k, path]) => [k, new Path2D(path as string)])) as Ground;
    })
    .catch((e) => {
      geometry = undefined;
      throw e;
    }));
}

function circle(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  c.beginPath();
  c.arc(x, y, r, 0, 2 * Math.PI);
  c.fillStyle = color;
  c.fill();
}
function label(
  c: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  size = 11,
  weight = 500,
) {
  c.font = weight + " " + size + 'px "Inter Variable", sans-serif';
  c.lineJoin = "round";
  c.lineWidth = 3;
  c.strokeStyle = "#0c1724cf";
  c.strokeText(text, x, y);
  c.fillStyle = color;
  c.fillText(text, x, y);
}
function line(c: CanvasRenderingContext2D, track: Track, width: number, color: string) {
  c.beginPath();
  track.points.forEach((p) => c.lineTo(...p));
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
export function screen([px, py]: Point, cam: Camera, w: number, h: number): Point {
  return [(px - cam.x) * cam.scale + w / 2, (py - cam.y) * cam.scale + h / 2];
}
const regions: [string, number, number][] = [
  ["MISSOURI", -92.46, 38.09],
  ["KENTUCKY", -84.6, 37.43],
  ["TENNESSEE", -86.1, 35.63],
  ["ILLINOIS", -89.5, 40.1],
  ["MICHIGAN", -85.1, 43.8],
  ["OHIO", -82.85, 40.65],
  ["INDIANA", -86.54, 40.65],
  ["PENNSYLVANIA", -77.6, 41],
  ["VIRGINIA", -78.4, 37.52],
  ["NORTH CAROLINA", -78.8, 35.5],
  ["GEORGIA", -83.44, 32.7],
  ["ALABAMA", -86.8, 33],
  ["ARKANSAS", -92.3, 34.7],
  ["TEXAS", -100, 31.8],
  ["OKLAHOMA", -97, 35.18],
  ["KANSAS", -98, 38.46],
  ["NEW YORK", -75.1, 42.9],
  ["IOWA", -93.8, 42.3],
  ["WISCONSIN", -89.88, 44],
  ["ONTARIO", -80.5, 43.78],
  ["MISSISSIPPI", -89.6, 32.73],
  ["LOUISIANA", -92.6, 31.3],
  ["NEW MEXICO", -106.1, 34.4],
  ["WEST VIRGINIA", -80.42, 38.8],
  ["SOUTH CAROLINA", -80.5, 33.84],
];
export function drawBase(
  c: CanvasRenderingContext2D,
  map: Ground | null,
  cam: Camera,
  w: number,
  h: number,
  layers: Layers,
  routes: Set<Track>,
  selected?: FleetUnit,
) {
  const s = cam.scale;
  c.fillStyle = map ? "#0a1928" : "#172738";
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(w / 2 - cam.x * s, h / 2 - cam.y * s);
  c.scale(s, s);
  c.lineJoin = "round";
  c.lineCap = "round";
  if (map) {
    const stroke = (p: Path2D, color: string, size: number) => {
      c.lineWidth = size / s;
      c.strokeStyle = color;
      c.stroke(p);
    };
    c.fillStyle = "#1b2b3c";
    c.fill(map.land, "evenodd");
    c.fillStyle = "#263c51";
    c.fill(map.city);
    stroke(map.river, "#122031", 1.25);
    c.fillStyle = "#0a1928";
    c.fill(map.lake, "evenodd");
    stroke(map.lake, "#395165", 0.9);
    stroke(map.state, "#435368", 1);
    if (layers.roads && s >= 0.011) {
      if (s > 0.019) stroke(map.road, "#2a4054", s > 0.075 ? 0.8 : 0.58);
      stroke(map.interstate, "#40566a", s > 0.075 ? 1.4 : 0.93);
    }
  }
  if (layers.routes) {
    for (const track of routes) {
      line(c, track, 5 / s, selected ? "#307cef18" : "#2378fe29");
      line(c, track, 1.25 / s, selected ? "#4a9fff70" : "#4892ffdc");
    }
  }
  if (selected?.route) {
    line(c, selected.route, 9 / s, "#19baff40");
    line(c, selected.route, 3 / s, "#69daff");
  }
  c.restore();
  const cells: [number, number, number][] = [];
  const place = (x: number, y: number, l: number) => {
    if (
      x < 5 ||
      x + l > w - 5 ||
      y < 10 ||
      y > h - 10 ||
      cells.some(([a, b, r]) => y > b - 17 && y < b + 17 && x + l > a - 8 && x < a + r + 8)
    )
      return false;
    cells.push([x, y, l]);
    return true;
  };
  c.textAlign = "left";
  c.textBaseline = "middle";
  for (const hub of config.hubs) {
    const [x, y] = screen(basePoints.get(hub.id)!, cam, w, h);
    if (layers.hubs) cells.push([x - 70, y, 140]);
  }
  if (layers.gateways && s < 0.026)
    for (const g of crossings) {
      const [x, y] = screen(g.point, cam, w, h);
      cells.push([x - 62, y, 130]);
    }
  if (layers.labels) {
    if (s > 0.021)
      for (const [name, lon, lat] of regions) {
        const [x, y] = screen(project(lon, lat), cam, w, h);
        const txt = name.split("").join(" ");
        if (place(x - txt.length * 2.4, y, txt.length * 4.8))
          label(c, txt, x - txt.length * 2.4, y, "#899db48c", s > 0.07 ? 11 : 9, 600);
      }
    for (const [name, px, py, pop] of cities) {
      if (crossings.some((c) => Math.hypot(px - c.point[0], py - c.point[1]) < 850)) continue;
      if (pop < (s < 0.024 ? 800000 : s < 0.05 ? 190000 : s < 0.09 ? 110000 : s < 0.19 ? 42000 : 0)) continue;
      const [x, y] = screen([px, py], cam, w, h);
      if (place(x, y, 10 + name.length * 6.2)) {
        circle(c, x, y, 1.55, "#8196af");
        label(c, name, x + 6, y, pop > 600000 ? "#b4c4d5" : "#95aabd", pop > 600000 ? 11.5 : 10.5);
      }
    }
  }
}

const crossings = config.crossings.map((c) => ({ ...c, point: trackFor(config.hubs[0].id, c.id).points.at(-1)! }));
export function drawTraffic(
  c: CanvasRenderingContext2D,
  cam: Camera,
  w: number,
  h: number,
  layers: Layers,
  units: FleetUnit[],
  minutes: number,
  time: number,
  readings: Map<string, Reading>,
  selected?: FleetUnit,
) {
  const screenPos = (p: Point) => screen(p, cam, w, h);
  const hits: Hit[] = [];
  c.clearRect(0, 0, w, h);
  c.textAlign = "left";
  c.textBaseline = "middle";
  const pulse = (x: number, y: number, tint: string, i: number) => {
    const t = (time / 2600 + i * 0.37) % 1;
    c.beginPath();
    c.arc(x, y, 7 + t * 13, 0, 2 * Math.PI);
    c.lineWidth = 1.4;
    c.strokeStyle = tint;
    c.globalAlpha = 0.76 * (1 - t);
    c.stroke();
    c.globalAlpha = 1;
  };
  if (selected?.route) {
    const { progress } = position(selected, minutes);
    const t = selected.route;
    c.beginPath();
    for (let i = 0; i < t.points.length && t.distance[i] <= t.length * progress; i++)
      c.lineTo(...screenPos(t.points[i]));
    c.lineTo(...screenPos(interpolate(t, progress).point));
    c.lineWidth = 3;
    c.strokeStyle = "#367cff";
    c.stroke();
    c.setLineDash([2, 12]);
    c.lineDashOffset = -(time / 80) % 14;
    c.lineCap = "round";
    c.lineWidth = 1.6;
    c.strokeStyle = "#ffffffaa";
    c.stroke();
    c.setLineDash([]);
  }
  if (layers.units) {
    const taken = new Set<number>();
    // Rank by urgency when several units share the same few pixels.
    for (const u of units) {
      if (!u.route || u === selected) continue;
      const { point, angle, progress } = position(u, minutes);
      const [x, y] = screenPos(point);
      if (x < -12 || x > w + 12 || y < -12 || y > h + 12) continue;
      const key = Math.floor(x / 8) + 10000 * Math.floor(y / 8);
      if (taken.has(key)) continue;
      taken.add(key);
      const status = signal(u),
        color = colors[status];
      c.globalAlpha = readings.size ? 0.22 : selected ? 0.42 : 1;
      if (!readings.size && !selected && status === "late" && progress > 0 && progress < 1) pulse(x, y, color, +u.unit);
      if (cam.scale > 0.06 && progress > 0 && progress < 1) {
        c.save();
        c.translate(x, y);
        c.rotate(angle);
        c.beginPath();
        c.moveTo(6, 0);
        c.lineTo(-4, 4);
        c.lineTo(-2, 0);
        c.lineTo(-4, -4);
        c.closePath();
        c.lineWidth = 1.5;
        c.strokeStyle = "#0f1b2a";
        c.stroke();
        c.fillStyle = color;
        c.fill();
        c.restore();
      } else {
        circle(c, x, y, 4.5, color + "35");
        circle(c, x, y, 3.3, "#10273e");
        circle(c, x, y, 2.4, color);
      }
      hits.push({ x, y, unit: u });
      c.globalAlpha = 1;
    }
  }
  // Labels share the exact bounds used for pointer hit-testing. At the
  // continental scale keep neighboring gateway pins visible, but thin text.
  if (layers.gateways && !readings.size) {
    const counts = new Map<string, number>();
    for (const u of units) if (u.manifest) counts.set(u.manifest.crossing, (counts.get(u.manifest.crossing) ?? 0) + 1);
    const occupied: LabelBox[] = [];
    for (const g of crossings) {
      const count = counts.get(g.name);
      if (!count || (selected && selected.manifest?.crossing !== g.name)) continue;
      const [x, y] = screenPos(g.point);
      if (x < 0 || x > w || y < 0 || y > h) continue;
      const color = "#60e4cf";
      circle(c, x, y, 9, "#29d7bf37");
      circle(c, x, y, 5.2, "#e3fff9");
      circle(c, x, y, 3.5, "#078a81");
      hits.push({ x, y, gateway: g.id });
      if (g.country === "CA" && layers.hubs && cam.scale < 0.048) continue;
      if (cam.scale < 0.013 && counts.size > 3 && !["mx_a", "mx_b", "calexico"].includes(g.id)) continue;
      const name = g.id === "windsor" ? "Windsor" : g.name;
      const width = Math.round(name.length * 6.7 + 12);
      const offset = g.id === "mx_b" || g.id === "calexico" ? -25 : 14;
      const tight = g.id === "mx_a" && (h < 385 || y > h - 76);
      const left = Math.min(w - width - 4, Math.max(4, tight ? x + 10 : x - width / 2));
      const top = tight ? y - 22 : y + offset;
      if (
        top < 4 ||
        top + 20 > h - 3 ||
        occupied.some(
          (o) => top < o.top + 24 && top + 24 > o.top && left < o.left + o.width + 6 && left + width + 6 > o.left,
        )
      )
        continue;
      const box = { left, top, width, height: 20 };
      occupied.push(box);
      c.beginPath();
      c.roundRect(left, top, width, 20, 4);
      c.fillStyle = "#072632ee";
      c.fill();
      label(c, name, left + 6, top + 10, color, 11.5, 650);
      hits.push({ x: left + width / 2, y: top + 10, gateway: g.id, box });
    }
  }
  if (layers.hubs) {
    const used: LabelBox[] = [];
    const hubs = config.hubs.map((hub) => ({ hub, point: screenPos(basePoints.get(hub.id)!) }));
    if (readings.size) hubs.sort((a, b) => a.point[1] - b.point[1]);
    hubs.forEach(({ hub, point: [x, y] }, i) => {
      if (x < -50 || x > w + 50 || y < -5 || y > h + 5) return;
      const count = units.filter((u) => u.hubId === hub.id).length;
      const showName =
        cam.scale > 0.022 ||
        ["detroit", "charlotte"].includes(hub.id) ||
        (cam.scale > 0.012 && hub.id === "darien") ||
        (cam.scale > 0.016 && hub.id === "cincinnati");
      const reading = readings.get(hub.id);
      const text = hub.name;
      const tint = reading?.color ?? "#5a9dff";
      const left = ["darien", "cincinnati", "indiana"].includes(hub.id);
      const textWidth = Math.max(text.length * 7.1 + 10, reading ? 60 : 0);
      const tx = (left && x > textWidth + 12) || x > w - textWidth - 12 ? x - textWidth - 11 : x + 11;
      if (reading) {
        const r = 9 + reading.weight * 8;
        const glow = c.createRadialGradient(x, y, 0, x, y, r * 1.8);
        glow.addColorStop(0, tint + "8c");
        glow.addColorStop(1, tint + "00");
        c.fillStyle = glow;
        c.fillRect(x - r * 2, y - r * 2, 4 * r, 4 * r);
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.strokeStyle = tint + "90";
        c.lineWidth = 1;
        c.stroke();
      }
      pulse(x, y, tint, i);
      circle(c, x, y, 9, "#337dff85");
      circle(c, x, y, 6.2, "#f2f7ff");
      circle(c, x, y, 3.9, reading?.color ?? "#2169ff");
      if (showName || reading) {
        const box = reading
          ? metricLabel(x, y, textWidth, w, h, left, used)
          : { left: tx, top: y - 10, width: textWidth, height: 20 };
        const mid = box.top + box.height / 2;
        if (reading && Math.abs(y - mid) > 10) {
          c.strokeStyle = tint + "bb";
          c.lineWidth = 1.2;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(box.left > x ? box.left : box.left + box.width, mid);
          c.stroke();
        }
        c.beginPath();
        c.roundRect(box.left, box.top, box.width, box.height, 5);
        c.fillStyle = "#0b1829ed";
        c.fill();
        label(c, text, box.left + 5, box.top + 10, count ? "#fff" : "#98a8ba", 11.5, 650);
        if (reading) label(c, reading.value, box.left + 5, box.top + 25, tint, 13, 700);
        hits.push({ x: box.left + textWidth / 2, y: mid, hub: hub.id, box });
      }
      hits.push({ x, y, hub: hub.id });
    });
  }
  if (selected) {
    const { point, angle } = position(selected, minutes);
    const [x, y] = screenPos(point);
    pulse(x, y, "#fff", 0);
    circle(c, x, y, 14, "#ffffff38");
    circle(c, x, y, 10.5, "#fff");
    circle(c, x, y, 9, "#2268ef");
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.fillStyle = "white";
    c.beginPath();
    c.moveTo(6, 0);
    c.lineTo(-4, 5);
    c.lineTo(-2, 0);
    c.lineTo(-4, -5);
    c.fill();
    c.restore();
    c.fillStyle = "#fff";
    c.beginPath();
    c.roundRect(x - 26, y - 44, 52, 22, 5);
    c.fill();
    c.fillStyle = "#122540";
    c.font = 'bold 12px "Inter Variable", sans-serif';
    c.textAlign = "center";
    c.fillText("#" + selected.unit, x, y - 32);
    hits.push({ x, y, unit: selected });
  }
  return hits;
}
