/**
 * Offline receipt verifier.
 *
 *   npm run verify -- receipt.json [--request req_…] [--lamp lamp_…]
 *
 * Uses the public key committed in shared/receipt-key.json, or --key <file>.
 * No network access is needed or used.
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { verifyReceipt } from "../shared/receipt";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { key: { type: "string", default: "shared/receipt-key.json" }, request: { type: "string" }, lamp: { type: "string" } },
});
if (!positionals[0]) {
  console.error("Usage: npm run verify -- <receipt.json> [--key key.json] [--request req_…] [--lamp lamp_…]");
  process.exit(2);
}
const signed = JSON.parse(readFileSync(positionals[0], "utf8"));
const keyFile = JSON.parse(readFileSync(values.key!, "utf8"));
const report = await verifyReceipt(signed, keyFile.publicKey ?? keyFile, { requestId: values.request, lampId: values.lamp });
for (const check of report.checks) console.log(`${check.passed ? "ok  " : "FAIL"} ${check.id.padEnd(20)} ${check.detail}`);
console.log(`\n${report.valid ? "VALID" : "INVALID"}: ${report.warning}`);
process.exit(report.valid ? 0 : 1);
