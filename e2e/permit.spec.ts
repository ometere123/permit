import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { STATUS_WORDS } from "../app/_ui/status";
import type { CaseStatus } from "../shared/domain";

const audit = async (page: Page) => {
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual([]);
};
// Measured against the device's width: a phone widens window.innerWidth to fit whatever overflows.
const noSideScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);

async function openDesk(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Apply to switch it off" }).click();
  await page.waitForURL(/\/desk\/ses_/);
}

async function fileApplication(page: Page, reason: string) {
  await page.getByLabel("State your reason for wanting darkness").pressSequentially(reason, { delay: 60 });
  await expect(page.getByText(`Stated reason: “${reason}`)).toBeVisible();
  await page.getByRole("button", { name: "File application" }).click();
  await page.waitForURL(/\/case\/req_/);
}

test("the task is obvious and the lamp starts lit @phone", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("you will need a permit");
  await expect(page.getByRole("img", { name: "The light bulb is on" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply to switch it off" })).toBeInViewport();
  await noSideScroll(page);
  await audit(page);
});

test("a guest switches the lamp off and checks the receipt @phone", async ({ page }) => {
  await openDesk(page);
  await expect(page.getByRole("heading", { name: "Your lamp is on." })).toBeVisible();
  await audit(page);
  await fileApplication(page, "I would like to sleep, please.");

  const sign = page.getByRole("button", { name: "Countersign", exact: true });
  await expect(sign).toBeVisible({ timeout: 60_000 });
  // No scrolling to find the one thing being asked for, on a phone included.
  await expect(sign).toBeInViewport();
  await expect(page.getByRole("img", { name: "The light bulb is on" })).toBeVisible();
  await noSideScroll(page);
  await audit(page);
  await sign.click();

  // Lights out: once, with a tally taken from the record.
  const ceremony = page.getByRole("dialog", { name: "Goodnight." });
  await expect(ceremony).toBeVisible({ timeout: 90_000 });
  await expect(ceremony.getByText("Difference in darkness: none.")).toBeVisible();
  // Judge contrast once night has fallen, not half way there.
  await ceremony.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((animation) => animation.finished)));
  await noSideScroll(page);
  await audit(page);
  await ceremony.getByRole("button", { name: "Back to the case file" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The lamp is off. Goodnight.");
  await expect(page.getByRole("img", { name: "The light bulb is off" })).toBeVisible();
  await expect(page.getByText("11 of 12 seals inked")).toBeVisible();
  await audit(page);

  // Every seal opens its file, by pointer or keyboard.
  const seal = page.getByRole("button", { name: /^1\. .*recorded: open its file/ });
  await seal.focus();
  await page.keyboard.press("Enter");
  const dossier = page.locator("dialog.dossier");
  await expect(dossier).toBeVisible();
  await expect(dossier.getByText("press-stamp-ledger")).toBeVisible();
  await noSideScroll(page);
  await audit(page);
  await page.keyboard.press("Escape");
  await expect(dossier).toHaveCount(0);

  // Refresh keeps the same observed state.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The lamp is off. Goodnight.");

  await page.getByRole("link", { name: "Open the signed receipt" }).click();
  await expect(page.getByText("Signature and contents verified.")).toBeVisible({ timeout: 60_000 });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download receipt" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^permit-DI-[0-9A-F]{6}\.json$/);

  // The offline verifier, given this ledger's published key.
  const saved = test.info().outputPath("receipt.json");
  await file.saveAs(saved);
  const key = test.info().outputPath("key.json");
  writeFileSync(key, JSON.stringify(await (await page.request.get("/api/receipt-key")).json()));
  const verify = (path: string) => execFileSync("npx", ["tsx", "scripts/verify.ts", path, "--key", key], { encoding: "utf8" });
  expect(verify(saved)).toContain("VALID:");
  const forged = test.info().outputPath("forged.json");
  writeFileSync(forged, readFileSync(saved, "utf8").replace("I would like to sleep", "I would like to party"));
  expect(() => verify(forged)).toThrow();
  await page.getByRole("button", { name: "Claim a second switch-off" }).click();
  await expect(page.getByText(/Claim a second switch-off: rejected/)).toBeVisible();
  await noSideScroll(page);
  await audit(page);
});

test("the case finishes with the page shut, and says so on return", async ({ page, context }) => {
  await openDesk(page);
  await fileApplication(page, "I will not be watching.");
  await page.getByRole("button", { name: "Countersign", exact: true }).click({ timeout: 60_000 });
  await expect(page.getByText("You may close this page.")).toBeVisible();
  const url = page.url();
  await page.close();
  // Longer than the departments and the cooling-off take; nothing of ours is open.
  await new Promise((resolve) => setTimeout(resolve, 50_000));

  const back = await context.newPage();
  await back.goto(url);
  const ceremony = back.getByRole("dialog", { name: "Goodnight." });
  await expect(ceremony).toBeVisible();
  await ceremony.getByRole("button", { name: "Back to the case file" }).click();
  await expect(back.locator(".away")).toContainText(/While you were away \(\d+ s\).*the case is closed/);
  await back.goto("/");
  await expect(back.getByRole("link", { name: "Return to your desk" })).toBeVisible();
});

test("withdrawing during the cooling-off keeps the lamp on", async ({ page }) => {
  await openDesk(page);
  const control = page.url().replace("/desk/", "/control/");
  await page.goto(control);
  await audit(page);
  await page.locator("li", { hasText: "Change your mind" }).getByRole("button", { name: "File it" }).click();
  await page.waitForURL(/\/case\/req_/);
  await page.getByRole("button", { name: "Countersign", exact: true }).click({ timeout: 60_000 });
  await expect(page.getByText(/of mandatory reflection remain/)).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: "Withdraw application" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("You withdrew it. The lamp stays on.");
  await expect(page.getByRole("img", { name: "The light bulb is on" })).toBeVisible();
});

test("two applications for one lamp end in one switch-off, and the desk says so", async ({ page }) => {
  await openDesk(page);
  await page.goto(page.url().replace("/desk/", "/control/"));
  await expect(page.getByRole("heading", { name: "Three ways to upset the Department" })).toBeVisible();
  const tile = page.locator("li", { hasText: "Two applications, one lamp" });
  await tile.getByRole("button", { name: "File both" }).click();
  await tile.getByRole("button", { name: "Countersign both" }).click({ timeout: 90_000 });
  await expect(tile.getByText("Two valid applications, one switch-off.")).toBeVisible({ timeout: 120_000 });
  await expect(tile.getByRole("button", { name: "Countersign both" })).toHaveCount(0);
  await audit(page);

  // The lamp is spent: a drill that needs it lit offers a new desk, at the stress desk.
  const spent = page.url();
  await page.locator("li", { hasText: "Jam the stamp press" }).getByRole("button", { name: "Needs a fresh desk" }).click();
  await expect(page).not.toHaveURL(spent);
  await expect(page.getByText("Fresh desk opened.")).toBeInViewport();
  await expect(page.getByRole("heading", { name: "The stress desk" })).toBeVisible();
  await expect(page.locator("li", { hasText: "Jam the stamp press" }).getByRole("button", { name: "File it" })).toBeEnabled();
});

test("the whole counter works from a keyboard", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to the counter" })).toBeFocused();
  const apply = page.getByRole("button", { name: "Apply to switch it off" });
  for (let i = 0; i < 12 && !(await apply.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
  await expect(apply).toBeFocused();
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/desk\/ses_/);
});

test("reduced motion stops the machinery", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openDesk(page);
  await fileApplication(page, "Quietly, please.");
  const active = page.locator('.stages li[data-state="active"] .stage-mark').first();
  await expect(active).toBeVisible();
  expect(await active.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
});

test("another visitor cannot open someone else's case", async ({ page, browser }) => {
  await openDesk(page);
  await fileApplication(page, "Private darkness.");
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(page.url());
  await expect(stranger.getByRole("heading", { name: "This case file is not available." })).toBeVisible();
});

test("the guide says where the workflow runs, and the desks survive a refresh @phone", async ({ page }) => {
  await page.goto("/guide");
  await expect(page.locator(".connection")).toContainText(process.env.PERMIT_BASE_URL ? "connected to Inngest Cloud" : "local Inngest dev server");
  await openDesk(page);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your lamp is on." })).toBeVisible();
  await page.goto(page.url().replace("/desk/", "/control/"));
  await page.reload();
  await expect(page.getByRole("heading", { name: "The stress desk" })).toBeVisible();
  await noSideScroll(page);
  await audit(page);
});

test("every published exhibit says plainly how its case ended @phone", async ({ page }) => {
  const exhibits = (await (await page.request.get("/api/exhibits")).json()) as { id: string; status: CaseStatus }[];
  test.skip(exhibits.length === 0, "nothing has been published on this ledger");
  for (const exhibit of exhibits) {
    await page.goto(`/exhibits/${exhibit.id}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(STATUS_WORDS[exhibit.status].line);
    await noSideScroll(page);
    await audit(page);
  }
});

test("guide, exhibits and unknown pages are sound @phone", async ({ page }) => {
  for (const path of ["/guide", "/exhibits"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await noSideScroll(page);
    await audit(page);
  }
  const missing = await page.goto("/no-such-counter");
  expect(missing?.status()).toBe(404);
});
