/**
 * Provisions and deploys the ledger: D1 database, migrations, Worker, secrets.
 * Safe to run again. Nothing secret is printed, and no account detail is
 * written into a tracked file.
 *
 *   VERCEL_TEAM_SLUG=… VERCEL_PROJECT_NAME=… npm run deploy:ledger
 *
 * Needs CLOUDFLARE_API_TOKEN (Workers Scripts + D1 edit). Where the token is
 * injected by a network proxy, any placeholder value will do.
 */
import { execFileSync } from "node:child_process";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { canonical, sha256 } from "../shared/canonical";

const API = "https://api.cloudflare.com/client/v4";
const NAME = "permit-ledger";
const token = process.env.CLOUDFLARE_API_TOKEN ?? "injected-by-proxy";
const team = process.env.VERCEL_TEAM_SLUG;
const project = process.env.VERCEL_PROJECT_NAME;
if (!team || !project) throw new Error("Set VERCEL_TEAM_SLUG and VERCEL_PROJECT_NAME: the ledger only answers that project.");

async function cf<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...init.headers },
  });
  const data = (await res.json()) as { success: boolean; result: T; errors?: Array<{ message: string }> };
  if (!data.success) throw new Error(`Cloudflare ${res.status}: ${data.errors?.map((e) => e.message).join("; ")}`);
  return data.result;
}

async function accountId() {
  if (process.env.CLOUDFLARE_ACCOUNT_ID) return process.env.CLOUDFLARE_ACCOUNT_ID;
  const accounts = await cf<Array<{ id: string }>>("/accounts");
  if (accounts.length !== 1) throw new Error("Set CLOUDFLARE_ACCOUNT_ID.");
  return accounts[0]!.id;
}

const account = await accountId();
const found = await cf<Array<{ name: string; uuid: string }>>(`/accounts/${account}/d1/database?name=${NAME}`);
const database =
  found.find((d) => d.name === NAME) ??
  (await cf<{ uuid: string; name: string }>(`/accounts/${account}/d1/database`, {
    method: "POST",
    body: JSON.stringify({ name: NAME, primary_location_hint: "enam" }),
  }));

const config = JSON.parse(
  readFileSync("worker/wrangler.jsonc", "utf8").replace(/^\s*\/\/.*$/gm, ""),
) as Record<string, unknown> & { d1_databases: Array<Record<string, string>> };
config.d1_databases[0]!.database_id = database.uuid;
config.vars = {
  ...(config.vars as Record<string, unknown> | undefined),
  OIDC_ISSUER: `https://oidc.vercel.com/${team}`,
  OIDC_AUDIENCE: `https://vercel.com/${team}`,
  OIDC_SUBJECT: `owner:${team}:project:${project}:environment:production`,
};
writeFileSync("worker/wrangler.deploy.json", JSON.stringify(config, null, 2));

const env = { ...process.env, CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account, CI: "1" };
const wrangler = (args: string[], input?: string) =>
  execFileSync("npx", ["wrangler", ...args, "-c", "worker/wrangler.deploy.json"], {
    env,
    input,
    encoding: "utf8",
    stdio: [input === undefined ? "ignore" : "pipe", "pipe", "inherit"],
  });

console.log("Applying migrations");
wrangler(["d1", "migrations", "apply", NAME, "--remote"]);
console.log("Deploying the Worker");
const deployed = wrangler(["deploy"]);
const url = deployed.match(/https:\/\/[^\s]+\.workers\.dev/)?.[0];

const existing = await cf<Array<{ name: string }>>(`/accounts/${account}/workers/scripts/${NAME}/secrets`);
const have = new Set(existing.map((s) => s.name));
const secrets: Record<string, string> = {};
// The signing key is made once; replacing it would orphan issued receipts.
// Its public half is committed so anyone can verify a receipt offline.
if (!have.has("RECEIPT_KEY") || !existsSync("shared/receipt-key.json")) {
  const { privateKey } = generateKeyPairSync("ed25519");
  const jwk = privateKey.export({ format: "jwk" });
  secrets.RECEIPT_KEY = JSON.stringify(jwk);
  const publicKey = { kty: "OKP", crv: "Ed25519", x: jwk.x! };
  const keyId = (await sha256(canonical(publicKey))).slice(0, 16);
  writeFileSync("shared/receipt-key.json", `${JSON.stringify({ keyId, publicKey }, null, 2)}\n`);
}
mkdirSync(".local", { recursive: true });
if (!have.has("OPERATOR_KEY") || !existsSync(".local/operator-key")) {
  secrets.OPERATOR_KEY = randomBytes(32).toString("hex");
  writeFileSync(".local/operator-key", secrets.OPERATOR_KEY, { mode: 0o600 });
}
if (Object.keys(secrets).length) {
  console.log(`Setting secrets: ${Object.keys(secrets).join(", ")}`);
  wrangler(["secret", "bulk"], JSON.stringify(secrets));
}
console.log(`Ledger ready${url ? ` at ${url}` : ""}`);
if (url) writeFileSync(".local/ledger-url", url);
