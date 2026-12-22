/**
 * Records the demonstration against a live site, as an ordinary guest, and takes
 * the screenshots. Nothing is staged: every screen is what the browser showed.
 * The captions along the bottom are added by this script.
 *
 *   npm run demo -- --base https://… [--video .local/demo] [--shots docs/screenshots]
 *
 * Writes <video>/walkthrough.mp4 (needs ffmpeg) and PNG screenshots.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { chromium, devices, type Page } from "@playwright/test";

const { values } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3000" },
    video: { type: "string", default: ".local/demo" },
    shots: { type: "string", default: "docs/screenshots" },
  },
});
const base = values.base!.replace(/\/$/, "");
mkdirSync(values.video!, { recursive: true });
mkdirSync(values.shots!, { recursive: true });

const size = { width: 1280, height: 720 };
const browser = await chromium.launch();
const raw = mkdtempSync(join(tmpdir(), "permit-demo-"));
const context = await browser.newContext({ baseURL: base, viewport: size, recordVideo: { dir: raw, size } });
const page = await context.newPage();
const pause = (seconds: number) => page.waitForTimeout(seconds * 1000);

async function caption(text: string) {
  await page.evaluate((words) => {
    let bar = document.getElementById("demo-caption");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "demo-caption";
      bar.style.cssText =
        "position:fixed;left:0;right:0;bottom:0;z-index:9999;background:#14110d;color:#fdf6e3;font:600 20px/1.4 system-ui,sans-serif;padding:14px 28px;text-align:center;pointer-events:none";
      document.body.append(bar);
    }
    bar.textContent = words;
  }, text);
}
/** A still without the caption bar. */
async function still(target: Page, name: string, fullPage = false) {
  await target.evaluate(() => document.getElementById("demo-caption")?.style.setProperty("visibility", "hidden"));
  await target.screenshot({ path: join(values.shots!, `${name}.png`), fullPage });
  await target.evaluate(() => document.getElementById("demo-caption")?.style.setProperty("visibility", "visible"));
}
const scrollTo = async (name: string | RegExp) => {
  await page.getByRole("heading", { name }).first().evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "start" }));
  await pause(1.2);
};

await page.goto("/");
await caption("PERMIT: the government department you need in order to switch off one light bulb.");
await pause(4);
await still(page, "01-landing");
await page.getByRole("button", { name: "Apply to switch it off" }).click();
await page.waitForURL(/\/desk\/ses_/);
const desk = page.url();
await caption("No account. You get a desk, and a lamp of your own. It is on.");
await pause(3.5);
await caption("State your reason. A debounced clerk reads only your last draft.");
await page.getByLabel("State your reason for wanting darkness").pressSequentially("I would like to sleep, please.", { delay: 75 });
await pause(4);
await still(page, "02-desk");
await page.getByRole("button", { name: "File application" }).click();
await page.waitForURL(/\/case\/req_/);
const caseUrl = page.url();
await caption("Filing starts a real Inngest workflow. Every mark on this page is a step it reported.");
const sign = page.getByRole("button", { name: "Countersign", exact: true });
await sign.waitFor({ timeout: 90_000 });
await pause(2);
await still(page, "03-awaiting-countersignature");
await caption("It will not proceed without you: it is waiting for your countersignature.");
await pause(3);
await sign.click();
await caption("Four departments attest in parallel. Their stamps are filed in batches. Then a mandatory cooling-off.");
await page.getByRole("heading", { name: "Departmental attestations" }).evaluate((el) => el.scrollIntoView({ behavior: "smooth" }));
await pause(8);
await still(page, "04-departments");
await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
await page.getByRole("heading", { level: 1, name: "The lamp is off. Goodnight." }).waitFor({ timeout: 120_000 });
await caption("Only now, with everything satisfied, is the lamp switched off. Exactly once.");
await pause(4);
await still(page, "05-lamp-off");
await scrollTo("The official notice");
await caption("The notice is written by one of two deterministic writers (no language model) and scored by Inngest.");
await pause(4);
await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
await pause(1);
await page.getByRole("link", { name: "Open the signed receipt" }).click();
await page.getByText("Signature and contents verified.").waitFor({ timeout: 90_000 });
await caption("A signed receipt, checked in your browser, or offline with one command.");
await pause(3);
await still(page, "06-receipt");
await page.getByRole("button", { name: "Claim a second switch-off" }).click();
await caption("Edit the receipt and the signature fails.");
await pause(3.5);

await page.goto(desk.replace("/desk/", "/control/"));
await page.getByRole("heading", { name: "The stress desk" }).waitFor();
await caption("The stress desk makes the Department struggle: outages, expiry, rivals, floods.");
await pause(3);
await still(page, "07-stress-desk");
const drill = page.locator("li", { hasText: "Jump the queue" });
await drill.getByRole("button", { name: "Run drill" }).click();
await caption("Five routine files, then one urgent one. Throttled to one start every three seconds; urgent jumps the queue.");
await scrollTo("Drill results");
await pause(19);
await still(page, "08-priority-drill");

await page.goto("/exhibits");
await page.getByRole("heading", { level: 1 }).waitFor();
await pause(1);
await caption("Public exhibits: cancelled, expired, rejected, blocked and competing cases, with their native run IDs.");
await pause(5);
await still(page, "09-exhibits");
/** Opens a published case at its technical record. Exhibits are real finished runs. */
async function record(title: RegExp, heading: "Workflow journal" | "Ledger effect", words: string) {
  await page.goto("/exhibits");
  await page.getByRole("listitem").filter({ hasText: title }).getByRole("link", { name: "Case file" }).click();
  await page.getByRole("heading", { level: 1 }).waitFor();
  await caption(words);
  await pause(2.5);
  await page.locator("details.record > summary").click();
  await scrollTo(heading);
}
await record(/stamp press jams once/, "Workflow journal", "A finished drill: the stamp press failed once, Inngest retried that step alone, and the case completed.");
await page.getByRole("cell", { name: /\(failed\)/ }).first().evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "center" }));
await pause(5);
await still(page, "11-exhibit-retry");
await record(/lamp: the first/, "Ledger effect", "Two applications for one lamp queue for one lever. The rival got there; this one changed nothing.");
await pause(4);
await still(page, "12-exhibit-rival");

await page.goto("/guide");
await caption("All twelve Inngest primitives, what each one does here, and what is and is not true.");
await scrollTo("The twelve procedures");
await pause(4);
await still(page, "10-guide");
await page.mouse.wheel(0, 700);
await pause(3);
await page.goto("/");
await caption("PERMIT. Please do not switch anything off without one.");
await pause(4);

const video = page.video()!;
await context.close();
const webm = await video.path();

// The phone layout.
const desktop = await browser.newContext({ baseURL: base });
const exhibits = (await (await desktop.request.get("/api/exhibits")).json()) as { id: string; title: string }[];
const finished = exhibits.find((e) => /ordinary bedtime/.test(e.title));
const phone = await browser.newContext({ ...devices["Pixel 7"], baseURL: base });
const small = await phone.newPage();
await small.goto("/");
await small.waitForTimeout(800);
await still(small, "13-phone-landing");
if (finished) {
  await small.goto(`/exhibits/${finished.id}`);
  await small.getByRole("heading", { level: 1 }).waitFor();
  await small.waitForTimeout(1200);
  await still(small, "14-phone-case");
}
await browser.close();

const out = join(values.video!, "walkthrough.mp4");
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", webm, "-c:v", "libx264", "-preset", "slow", "-crf", "26", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", out]);
rmSync(raw, { recursive: true, force: true });
console.log(`recorded ${out} from ${base}; case ${caseUrl.split("/case/")[1]!.split("?")[0]}`);
