// Guards the two hard constraints: UI never imports generators, and no logo assets exist.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");
function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

describe("architecture", () => {
  it("no component or page imports the data generators", () => {
    const files = [...walk(path.join(root, "app")), ...walk(path.join(root, "components"))].filter((f) => /\.tsx?$/.test(f));
    expect(files.length).toBeGreaterThan(20);
    for (const f of files) expect(readFileSync(f, "utf8"), f).not.toMatch(/lib\/data\//);
  });
  it("only the tool catalog reads the seeded world", () => {
    const files = walk(path.join(root, "lib")).filter((f) => /\.tsx?$/.test(f) && !f.includes(`${path.sep}data${path.sep}`));
    const importers = files.filter((f) => /from "@\/lib\/data\/world"/.test(readFileSync(f, "utf8"))).map((f) => path.relative(root, f));
    expect(importers).toEqual(["lib/tools/catalog.ts"]);
  });
  it("keeps the portable UI independent of standalone image files", () => {
    const images = [...walk(path.join(root, "public")), ...walk(path.join(root, "app")), ...walk(path.join(root, "components"))].filter((f) => /\.(png|jpe?g|svg|gif|webp|ico)$/i.test(f));
    expect(images).toEqual([]);
  });
});
