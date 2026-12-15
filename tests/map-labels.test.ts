import { expect, it } from "vitest";
import { drawTraffic, initialLayers } from "@/components/fleet/cartography";
import { config } from "@/lib/config";

// The map draws text and registers tap regions from the same bounds.
// Verify those regions without requiring a browser canvas in the test runner.
const noop = () => undefined;
const context = {
  arc: noop,
  beginPath: noop,
  fill: noop,
  fillRect: noop,
  clearRect: noop,
  lineTo: noop,
  moveTo: noop,
  roundRect: noop,
  stroke: noop,
  strokeText: noop,
  fillText: noop,
  createRadialGradient: () => ({ addColorStop: noop }),
} as unknown as CanvasRenderingContext2D;
const readings = new Map(config.hubs.map((hub) => [hub.id, { value: "105.0%", color: "#3eeac3", weight: 1 }]));

it.each([
  [320, 268],
  [360, 397],
  [390, 482],
  [494, 299],
])("keeps all six hub values separate above playback at %i × %i", (w, h) => {
  const camera = { x: -200, y: 920, scale: Math.min((w - 60) / 10800, (h - 140) / 9650) };
  const hits = drawTraffic(context, camera, w, h, initialLayers, [], 0, 0, readings);
  const labels = hits.flatMap((hit) => (hit.box ? [hit.box] : []));
  expect(labels).toHaveLength(config.hubs.length);
  for (const [i, box] of labels.entries()) {
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.left + box.width).toBeLessThanOrEqual(w);
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.top + box.height).toBeLessThanOrEqual(h - 70);
    for (const other of labels.slice(0, i)) {
      const separate =
        box.left >= other.left + other.width ||
        other.left >= box.left + box.width ||
        box.top >= other.top + other.height ||
        other.top >= box.top + box.height;
      expect(separate).toBe(true);
    }
  }
});
