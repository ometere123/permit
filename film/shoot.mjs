// node shoot.mjs <out dir> <scene:time[,scene:time…]> [--w 1920 --h 1080 --n 48 --ext png]
import { createServer } from "node:http";
import { mkdirSync, readFileSync, existsSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { build } from "esbuild";
import { chromium } from "@playwright/test";
const { values: v, positionals: [out, list] } = parseArgs({ allowPositionals: true, options: { w: { type: "string", default: "1920" }, h: { type: "string", default: "1080" }, s: { type: "string", default: "1" }, n: { type: "string", default: "48" }, workers: { type: "string", default: "3" }, ext: { type: "string", default: "png" }, fps: { type: "string", default: "30" }, range: { type: "string" }, media: { type: "string", default: "../.local/film/media" } } });
const root = resolve(import.meta.dirname), repo = resolve(root, ".."), media = resolve(root, v.media);
const js = (await build({ entryPoints: [join(root, "src/main.js")], bundle: true, format: "esm", write: false, logLevel: "error" })).outputFiles[0].text;
const css = ["@fontsource-variable/fraunces/full.css", "@fontsource-variable/instrument-sans/index.css", "@fontsource/courier-prime/400.css", "@fontsource/courier-prime/700.css"];
const type = { ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json", ".woff2": "font/woff2" };
const server = createServer((q, s) => {
  const p = decodeURIComponent(new URL(q.url, "http://x").pathname);
  if (p === "/") return s.setHeader("content-type", "text/html").end(`<!doctype html>${css.map((c) => `<link rel=stylesheet href="/nm/${c}">`).join("")}<style>body{margin:0;background:#000}</style><script type=module src=/main.js></script>`);
  if (p === "/main.js") return s.setHeader("content-type", "text/javascript").end(js);
  const f = p.startsWith("/nm/") ? join(repo, "node_modules", p.slice(4)) : p.startsWith("/media/") ? join(media, p.slice(7)) : p.startsWith("/shots/") ? join(repo, "docs/screenshots", p.slice(7)) : "";
  if (!f || p.includes("..") || !existsSync(f)) return s.writeHead(404).end();
  s.setHeader("content-type", type[extname(f)] ?? "application/octet-stream").end(readFileSync(f));
}).listen(0, "127.0.0.1"); await new Promise((r) => server.once("listening", r));
mkdirSync(out, { recursive: true }); const jobs = [];
if (v.range) { const [s, a, b] = v.range.split(":"); for (let i = Math.round(a * v.fps); i < Math.round(b * v.fps); i++) jobs.push([s, i / v.fps, `${s}-${String(i).padStart(5, "0")}`]); }
else for (const j of list.split(",")) { const [s, t] = j.split(":"); jobs.push([s, +t, `${s}-${t}`]); }
const t0 = Date.now(), total = jobs.length;
await Promise.all(Array.from({ length: Math.min(+v.workers, total) }, async () => {
  const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: +v.w, height: +v.h } });
  p.on("console", (m) => m.type() === "error" && console.log("page:", m.text().slice(0, 600))); p.on("pageerror", (e) => console.log("error:", e.stack.slice(0, 900)));
  await p.goto(`http://127.0.0.1:${server.address().port}/?w=${v.w}&h=${v.h}&s=${v.s}`); await p.waitForFunction("window.ready", null, { timeout: 60000 });
  for (let j; (j = jobs.shift()); ) { const a0 = Date.now(); await p.evaluate(([s, t, o]) => window.shoot(s, t, o), [j[0], j[1], { samples: +v.n, fps: +v.fps }]); await p.screenshot({ timeout: 240000, path: `${out}/${j[2]}.${v.ext}`, ...(v.ext === "jpg" ? { type: "jpeg", quality: 95 } : {}) }); if (process.env.TIMING) console.log(j[2], Date.now() - a0, 'ms'); }
  await b.close();
}));
server.close(); console.log(`${total} frames, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
