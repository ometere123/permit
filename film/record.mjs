// Films the live site as an ordinary guest. Every frame is a real screenshot with
// the time it was taken; clicks are logged so the edit can draw the pointer.
//   node record.mjs <landing|dark|hero|jam|race|lost|blank> [--base https://…]
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
const { values, positionals: [take] } = parseArgs({ allowPositionals: true, options: { base: { type: "string", default: "https://permit-illumination.vercel.app" }, out: { type: "string", default: "../.local/film/media/rolls" } } });
const out = resolve(import.meta.dirname, values.out), VIEW = { width: 1280, height: 1900 };
const browser = await chromium.launch(), page = await (await browser.newContext({ baseURL: values.base, viewport: VIEW, deviceScaleFactor: 3 })).newPage();
let roll = null; const now = () => Date.now() / 1000;
const start = (name, clip) => { rmSync(`${out}/${name}`, { recursive: true, force: true }); mkdirSync(`${out}/${name}`, { recursive: true }); roll = { name, clip, t0: now(), frames: [], events: [] }; };
const frame = async () => { const t = now() - roll.t0, f = `${String(roll.frames.length).padStart(4, "0")}.jpg`; await page.screenshot({ path: `${out}/${roll.name}/${f}`, type: "jpeg", quality: 88, clip: roll.clip, caret: "initial" }); roll.frames.push({ t: +t.toFixed(3), f }); };
const film = async (seconds) => { const end = now() + seconds; do await frame(); while (now() < end); };
const until = async (test, max = 100, after = 0) => { const end = now() + max; while (now() < end) { await frame(); if (await test()) { await film(after); return true; } } console.log("gave up:", roll.name); return false; };
const click = async (target, name) => { const b = await target.boundingBox(); roll?.events.push({ name, t: +(now() - roll.t0).toFixed(3), x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }); await target.click(); };
const cut = async () => { writeFileSync(`${out}/${roll.name}/roll.json`, JSON.stringify(roll)); console.log(roll.name, roll.frames.length, "frames", (now() - roll.t0).toFixed(1), "s", JSON.stringify(roll.events)); roll = null; };
const h1 = async () => (await page.locator("h1").first().innerText().catch(() => "")).replace(/\s+/g, " ");
const button = (name) => page.getByRole("button", { name, exact: true }), drill = (title) => page.locator("li", { hasText: title });
const desk = async () => { await page.goto("/"); await button("Apply to switch it off").click(); await page.waitForURL(/\/desk\/ses_/); await page.getByLabel("State your reason for wanting darkness").waitFor(); return page.url(); };
const stress = async () => { const d = await desk(); await page.goto(d.replace("/desk/", "/control/")); await page.getByRole("heading", { name: "The stress desk" }).waitFor(); await page.waitForTimeout(600); };
const CASE = { x: 40, y: 70, width: 1200, height: 1180 };

const takes = {
  async dark() { await page.setViewportSize({ width: 1600, height: 900 }); await desk(); await page.getByLabel("State your reason for wanting darkness").pressSequentially("I am the bulb. I would like to sleep, please.", { delay: 40 }); await page.getByText(/Stated reason/).waitFor(); await button("File application").click(); await button("Countersign").click({ timeout: 60000 }); const night = page.getByRole("dialog", { name: "Goodnight." }); await night.waitFor({ timeout: 110000 }); await button("Back to the case file").click(); await page.getByRole("link", { name: "Open the signed receipt" }).waitFor({ timeout: 90000 }); await button("Watch the lights-out").click(); await night.getByRole("link", { name: "Read the signed receipt" }).waitFor(); await page.waitForTimeout(2500); await page.screenshot({ path: `${out}/../ceremony.png` }); console.log(await night.innerText()); },
  async landing() { await page.setViewportSize({ width: 1280, height: 720 }); await page.goto("/"); await button("Apply to switch it off").waitFor(); await page.waitForTimeout(1500); await page.screenshot({ path: `${out}/../landing.png` }); },
  async hero() {
    await desk(); start("form", { x: 540, y: 90, width: 660, height: 640 }); await film(0.6);
    const box = page.getByLabel("State your reason for wanting darkness"); await click(box, "reason"); for (const ch of "I am the bulb. I would like to sleep, please.") { await page.keyboard.type(ch); await frame(); }
    roll.events.push({ name: "typed", t: +(now() - roll.t0).toFixed(3) }); await until(async () => /GAZETTE|STOP|Be it known/i.test(await page.locator(".preview .typed").innerText().catch(() => "")), 25, 1);
    await click(page.getByText("Urgent (there is a moth)"), "urgent"); await film(0.8); await click(button("File application"), "file"); await film(0.8); await cut();
    await page.waitForURL(/\/case\/req_/); start("case", CASE); await until(() => button("Countersign").isVisible(), 60, 2.2); await click(button("Countersign"), "sign");
    let last = ""; await until(async () => { const s = await h1(); if (s !== last) roll.events.push({ name: s, t: +(now() - roll.t0).toFixed(3) }); last = s; return /Goodnight/.test(s); }, 90, 3); await cut();
    start("notice", { x: 40, y: 1080, width: 1200, height: 420 }); await film(0.5); await cut();
    await page.getByRole("link", { name: "Open the signed receipt" }).waitFor({ timeout: 90000 }); await page.getByRole("link", { name: "Open the signed receipt" }).click(); await page.getByText("Signature and contents verified.").waitFor(); start("receipt", { x: 60, y: 70, width: 1160, height: 900 }); await film(1); await click(button("Change the reason"), "tamper"); await film(2.5); await cut();
  },
  async jam() {
    await stress(); start("jam-file", { x: 60, y: 70, width: 1160, height: 1080 }); await film(0.5); await click(drill("Jam the stamp press").getByRole("button"), "file"); await page.waitForURL(/\/case\/req_/); await cut();
    start("jam-case", CASE); await until(() => button("Countersign").isVisible(), 60, 0.5); await cut();
    await page.locator("details.record > summary").click(); const bad = page.getByRole("cell", { name: /\(failed\)/ }).first(); await bad.waitFor({ timeout: 30000 }); await page.waitForTimeout(1500); await bad.evaluate((e) => e.scrollIntoView({ block: "center" })); const b = await bad.boundingBox(); start("jam-journal", { x: 60, y: Math.round(b.y - 190), width: 1160, height: 420 }); roll.row = b; await film(0.5); await cut(); console.log("row", JSON.stringify(b)); await button("Countersign").click();
  },
  async race() {
    await stress(); const li = drill("Two applications, one lamp"); start("race", { x: 440, y: 900, width: 780, height: 260 }); await film(0.5); await click(li.getByRole("button"), "file both"); await until(() => li.getByRole("button", { name: "Countersign both" }).isVisible(), 30, 0.5); const links = await li.getByRole("link").evaluateAll((a) => a.map((x) => x.href)); await film(8); await click(li.getByRole("button", { name: "Countersign both" }), "sign both"); await film(3); await cut();
    const [a, b] = [page, await page.context().newPage()]; await b.goto(links[1]); await a.goto(links[0]); for (const [i, p] of [a, b].entries()) { await p.waitForFunction(() => /Goodnight|first|superseded|refused/i.test(document.querySelector("h1")?.innerText ?? ""), null, { timeout: 110000 }); await p.waitForTimeout(1500); mkdirSync(`${out}/race-end-${i}`, { recursive: true }); await p.screenshot({ path: `${out}/race-end-${i}/0000.jpg`, type: "jpeg", quality: 90, clip: CASE }); writeFileSync(`${out}/race-end-${i}/roll.json`, JSON.stringify({ name: `race-end-${i}`, clip: CASE, t0: 0, frames: [{ t: 0, f: "0000.jpg" }], events: [] })); console.log(i, (await p.locator(".case-head").innerText()).replace(/\s+/g, " ")); }
  },
  async lost() {
    await stress(); start("lost-file", { x: 60, y: 420, width: 1160, height: 740 }); await film(0.4); await click(drill("Lose a department’s file").getByRole("button"), "file"); await page.waitForURL(/\/case\/req_/); await cut();
    await button("Countersign").waitFor({ timeout: 60000 }); await button("Countersign").click(); start("lost", CASE); let last = ""; await until(async () => { const s = (await page.locator(".departments li").allInnerTexts()).map((x) => (/Passed/i.test(x) ? "P" : /Failed/i.test(x) ? "F" : "-")).join(""); if (s !== last) roll.events.push({ name: s, t: +(now() - roll.t0).toFixed(3) }); last = s; return s === "PPPP"; }, 90, 2); await cut();
  },
  async blank() {
    await stress(); start("blank-file", { x: 60, y: 420, width: 1160, height: 300 }); await film(0.4); await click(drill("Submit a blank form").getByRole("button"), "file"); await page.waitForURL(/\/case\/req_/); await cut(); start("blank", CASE); await until(async () => /refus|blank|invalid/i.test(await h1()), 40, 2); console.log(await h1(), "|", await page.locator(".reason").innerText().catch(() => "")); await cut();
  },
};
await takes[take](); await browser.close();
