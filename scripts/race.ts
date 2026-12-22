/**
 * Races a withdrawal against the lever on a live site. Each trial withdraws at a
 * different instant around the end of the cooling-off; whichever wins, the case,
 * the lamp and the effect record must tell the same story.
 *
 *   npm run race -- --base https://… [--out evidence/cloud]
 *
 * With PERMIT_OPERATOR_KEY set, trials do not draw on the public's allowance.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { isTerminal } from "../shared/domain";
import { Guest } from "./lib/guest";

const { values } = parseArgs({ options: { base: { type: "string", default: "http://localhost:3000" }, out: { type: "string" } } });
const target = { base: values.base!.replace(/\/$/, ""), operatorKey: process.env.PERMIT_OPERATOR_KEY };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, Math.max(0, ms)));

/** Milliseconds after the cooling-off ends at which to withdraw. */
const OFFSETS = [-1000, 0, 500, 1000, 1500, 2500, 4000, 6000];

async function trial(offsetMs: number) {
  const guest = await Guest.open(target);
  await guest.write("I may change my mind at the last possible moment.");
  const id = await guest.file();
  await guest.countersign(id);
  const cooling = await guest.until(id, (v) => v.cooloffUntil !== null, "the cooling-off");
  await sleep(cooling.cooloffUntil! + offsetMs - Date.now());
  const sentAt = Date.now();
  const answer = await guest.withdraw(id);
  const end = await guest.until(id, (v) => isTerminal(v.status), "an ending", 120);
  // Look again later: nothing may change after an ending.
  await sleep(8000);
  const later = await guest.view(id);
  const withdrawn = end.status === "CANCELED" && end.lamp.state === "ON" && end.lamp.version === 1 && end.effect === null;
  const switched = end.status === "COMPLETED" && end.lamp.state === "OFF" && end.lamp.version === 2 && end.effect?.afterVersion === 2;
  const consistent =
    (answer.cancelled ? withdrawn : switched) && later.status === end.status && later.lamp.version === end.lamp.version;
  return {
    requestId: id,
    withdrewAfterCoolingMs: sentAt - cooling.cooloffUntil!,
    winner: answer.cancelled ? "withdrawal" : "lever",
    status: later.status,
    lamp: later.lamp.state,
    lampVersion: later.lamp.version,
    effects: later.effect ? 1 : 0,
    consistent,
  };
}

const trials = [];
for (const offset of OFFSETS) {
  trials.push(await trial(offset));
  console.log(JSON.stringify(trials.at(-1)));
}
const report = {
  target: target.base,
  ranAt: new Date().toISOString(),
  trials: trials.length,
  consistent: trials.filter((t) => t.consistent).length,
  withdrawalWon: trials.filter((t) => t.winner === "withdrawal").length,
  leverWon: trials.filter((t) => t.winner === "lever").length,
  results: trials,
};
if (values.out) {
  mkdirSync(values.out, { recursive: true });
  writeFileSync(`${values.out}/race.json`, `${JSON.stringify(report, null, 2)}\n`);
}
console.log(`${report.consistent}/${report.trials} consistent; withdrawal won ${report.withdrawalWon}, lever won ${report.leverWon}`);
process.exit(report.consistent === report.trials ? 0 : 1);
