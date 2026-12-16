// Package the same workspaces and scenario in a self-contained HTML file.
// Only the router is replaced. No Next runtime configuration, keys or gate.
import { build } from "esbuild";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const read = (p) => readFileSync(p, "utf8");
const navigation = resolve("scripts/portable/navigation.tsx");
const bundle = await build({
  entryPoints: ["scripts/portable/index.tsx"],
  bundle: true,
  minify: true,
  write: false,
  outdir: "output",
  jsx: "automatic",
  format: "iife",
  target: "es2022",
  platform: "browser",
  alias: { "next/navigation": navigation, "next/link": navigation, "@": resolve(".") },
  define: { "process.env.NEXT_PUBLIC_COMPANY_NAME": JSON.stringify(process.env.NEXT_PUBLIC_COMPANY_NAME || ""), "process.env.NODE_ENV": '"production"', "process.env": "{}", "process.env.NEXT_PUBLIC_ADAPTER": '"mock"' },
  loader: { ".css": "empty", ".module.css": "local-css" },
  legalComments: "inline",
});
const cssDir = ".next/static/css";
const css = readdirSync(cssDir)
  .filter((p) => p.endsWith(".css"))
  .sort()
  .map((p) => read(cssDir + "/" + p))
  .join("\n")
  .replace(
    /url\(["']?\/_next\/static\/media\/([^"')]+\.woff2)["']?\)/g,
    (_, file) => "url(data:font/woff2;base64," + readFileSync(".next/static/media/" + file).toString("base64") + ")",
  );
if (!css.includes("data:font/woff2") || css.includes("/_next/static/media/") || !css.includes(".react-flow")) {
  throw new Error("Missing production styles. Run pnpm build first.");
}
const protect = (s) => s.replace(/<\/script/gi, "<\\/script");
// Optional private references are only embedded by an explicit local export.
function reference(key, path) {
  if (!path) return "";
  const png = readFileSync(path);
  if (png.readUInt32BE(0) !== 0x89504e47) throw new Error("Expected a PNG diagram");
  return `<script type="text/plain" id="map-${key}">${png.toString("base64")}</script>`;
}
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,interactive-widget=resizes-content">
  <meta name="theme-color" content="#ffffff">
  <meta name="robots" content="noindex,nofollow">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; base-uri 'none'">
  <title>TruckingOS · Offline simulation</title>
  <style>${css}
${bundle.outputFiles.find((f) => f.path.endsWith(".css")).text}</style></head><body>
  <div id="app"></div><noscript>Open this local file in a browser with JavaScript enabled.</noscript>
  ${reference("december",process.env.PRIVATE_DECEMBER_PNG)}${reference("november",process.env.PRIVATE_NOVEMBER_PNG)}
  <script type="application/json" id="offline-ground">${protect(read("public/network.json"))}</script>
  <script type="text/plain" id="font-license">${protect(read("node_modules/@fontsource-variable/inter/LICENSE"))}</script>
  <script>${protect(bundle.outputFiles.find((f) => f.path.endsWith(".js")).text)}</script>
</body></html>`;
mkdirSync("output", { recursive: true });
writeFileSync("output/TruckingOS.html", html);
console.log("Created output/TruckingOS.html (" + (Buffer.byteLength(html) / 1e6).toFixed(1) + " MB)");
