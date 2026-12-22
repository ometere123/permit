/**
 * One application on a live site, made in a real browser as an ordinary guest:
 * no account and no operator key. Saves what the guest saw, what the site
 * reported and what Inngest says about each run.
 *
 *   npm run journey -- --base https://… [--out evidence/cloud/guest-journey]
 *
 * With INNGEST_SIGNING_KEY set it also reads the preview run and every case run
 * straight from Inngest. Only names, states and times are kept.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import type { CaseView, DeskView, SignedReceipt } from "../shared/contract";
import { verifyReceipt } from "../shared/receipt";

const { values } = parseArgs({
  options: { base: { type: "string", default: "http://localhost:3000" }, out: { type: "string", default: "evidence/cloud/guest-journey" } },
});
const base = values.base!.replace(/\/$/, "");
const out = values.out!;
mkdirSync(out, { recursive: true });
const json = (name: string, value: unknown) => writeFileSync(`${out}/${name}`, `${JSON.stringify(value, null, 2)}\n`);
const timeline: { at: string; observed: string }[] = [];
const note = (observed: string) => {
  timeline.push({ at: new Date().toISOString(), observed });
  console.log(observed);
};

const browser = await chromium.launch();
const context = await browser.newContext({ baseURL: base, viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
const shot = (name: string) => page.screenshot({ path: `${out}/${name}.png` });
const get = async <T>(path: string): Promise<T> => {
  const res = await page.request.get(path);
  if (!res.ok()) throw new Error(`${res.status()} for ${path}`);
  return (await res.json()) as T;
};

const status = await get<{ revision: string | null; connection: string; admitting: boolean }>("/api/status");
note(`site revision ${status.revision}, Inngest ${status.connection}, admitting ${status.admitting}`);

await page.goto("/");
await page.getByRole("button", { name: "Apply to switch it off" }).click();
await page.waitForURL(/\/desk\/ses_/);
const sessionId = new URL(page.url()).pathname.split("/").pop()!;
note("desk opened as a guest; lamp ON");

const reason = "I would like to sleep, please.";
await page.getByLabel("State your reason for wanting darkness").pressSequentially(reason, { delay: 90 });
await page.locator(".preview .typed").waitFor({ timeout: 40_000 });
const { draft } = await get<DeskView>(`/api/session/${sessionId}`);
note(`preview read revision ${draft.previewRevision} of ${draft.revision}, after ${draft.edits} saves, run ${draft.previewRunId}`);
await shot("01-preview");

await page.getByRole("button", { name: "File application" }).click();
await page.waitForURL(/\/case\/req_/);
const requestId = new URL(page.url()).pathname.split("/").pop()!;
const view = () => get<CaseView>(`/api/requests/${requestId}?desk=${sessionId}`);
note(`filed ${requestId}`);

const sign = page.getByRole("button", { name: "Countersign", exact: true });
await sign.waitFor({ timeout: 90_000 });
note(`waiting for countersignature; lamp ${(await view()).lamp.state}`);
await shot("02-awaiting-countersignature");
await sign.click();
note("countersigned");

await page.getByRole("heading", { name: "Departmental attestations" }).evaluate((el) => el.scrollIntoView());
await page.getByRole("heading", { level: 1, name: "The lamp is off. Goodnight." }).waitFor({ timeout: 150_000 });
note("lamp OFF");
await page.getByRole("heading", { name: "Departmental attestations" }).evaluate((el) => el.scrollIntoView());
await shot("03-departments");
await page.getByRole("heading", { name: "The official notice" }).evaluate((el) => el.scrollIntoView());
await shot("04-evaluation");
await page.evaluate(() => window.scrollTo(0, 0));
await shot("05-lamp-off");

// The records office files Inngest's own account after the case ends.
const deadline = Date.now() + 300_000;
let done = await view();
while (!(done.receiptSealed && done.nativeRuns.length >= 6 && done.nativeRuns.every((r) => r.spans.length > 0))) {
  if (Date.now() > deadline) throw new Error("the records office did not finish in five minutes");
  await page.waitForTimeout(4000);
  done = await view();
}
note(`records filed: ${done.nativeRuns.length} runs with traces`);
json("case.json", { ...done, sessionId: "redacted", approval: { ...done.approval, nonce: null } });

const signed = await get<SignedReceipt>(`/api/requests/${requestId}/receipt?desk=${sessionId}`);
json("receipt.json", signed);
const key = await get<{ publicKey: JsonWebKey }>("/api/receipt-key");
const report = await verifyReceipt(signed, key.publicKey, { requestId, lampId: done.lamp.id });
note(`receipt ${report.valid ? "VALID" : "INVALID"}`);
writeFileSync(`${out}/verification.txt`, `${report.checks.map((c) => `${c.passed ? "ok  " : "FAIL"} ${c.id.padEnd(20)} ${c.detail}`).join("\n")}\n\n${report.valid ? "VALID" : "INVALID"}: ${report.warning}\n`);
await browser.close();

const native: unknown[] = [];
if (process.env.INNGEST_SIGNING_KEY) {
  type Span = { name?: string; stepType?: string; stepOp?: string; status?: string; startedAt?: string; endedAt?: string; children?: Span[] };
  const ask = async <T>(path: string): Promise<T> => {
    for (let attempt = 1; ; attempt++) {
      await new Promise((r) => setTimeout(r, 2100 * attempt));
      const res = await fetch(`https://api.inngest.com/v2${path}`, { headers: { authorization: `Bearer ${process.env.INNGEST_SIGNING_KEY}` } });
      if (res.ok) return ((await res.json()) as { data: T }).data;
      if (res.status !== 429 || attempt >= 4) throw new Error(`Inngest ${res.status} for ${path}`);
    }
  };
  const runs = [{ functionId: "preview-clerk", runId: draft.previewRunId! }, ...done.nativeRuns.map((r) => ({ functionId: r.functionId, runId: r.runId }))];
  for (const { functionId, runId } of runs) {
    const run = await ask<{ status?: string; queuedAt?: string; startedAt?: string; endedAt?: string }>(`/runs/${runId}`);
    const trace = await ask<{ rootSpan?: Span }>(`/runs/${runId}/trace`);
    const spans: unknown[] = [];
    const walk = (span: Span) => {
      if (span !== trace.rootSpan && span.name && span.name !== "executor.nonstep") {
        spans.push({ name: span.name, type: span.stepType ?? span.stepOp ?? "span", status: span.status, startedAt: span.startedAt, endedAt: span.endedAt });
      }
      span.children?.forEach(walk);
    };
    if (trace.rootSpan) walk(trace.rootSpan);
    native.push({ functionId, runId, status: run.status, queuedAt: run.queuedAt, startedAt: run.startedAt, endedAt: run.endedAt, spans });
    note(`Inngest: ${functionId} ${runId} ${run.status}, ${spans.length} spans`);
  }
  json("inngest-runs.json", native);
}

json("journey.json", {
  target: base,
  revision: status.revision,
  operatorKey: false,
  requestId,
  lampId: done.lamp.id,
  reason,
  preview: { runId: draft.previewRunId, revision: draft.previewRevision, saves: draft.edits, readings: draft.previews },
  result: { status: done.status, lamp: done.lamp.state, lampVersion: done.lamp.version, effect: done.effect },
  secondsFilingToDark: (done.completedAt! - done.createdAt) / 1000,
  receipt: { digest: signed.digest, keyId: signed.keyId, valid: report.valid },
  timeline,
});
process.exit(done.status === "COMPLETED" && done.lamp.version === 2 && report.valid ? 0 : 1);
