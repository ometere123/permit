/** Runs the real Worker against a real (local) D1 database. */
import { generateKeyPairSync } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";

const root = fileURLToPath(new URL("../..", import.meta.url));

/** Splits a migration into statements, keeping trigger bodies whole. */
export function statements(sql: string): string[] {
  const out: string[] = [];
  let buffer: string[] = [];
  let inTrigger = false;
  for (const line of sql.split("\n")) {
    if (line.trim().startsWith("--") || !line.trim()) continue;
    buffer.push(line);
    if (/^\s*CREATE TRIGGER/i.test(line)) inTrigger = true;
    const ends = inTrigger ? /^\s*END;\s*$/i.test(line) : /;\s*$/.test(line);
    if (ends) {
      out.push(buffer.join("\n").replace(/;\s*$/, ""));
      buffer = [];
      inTrigger = false;
    }
  }
  return out;
}

export async function startLocalStore(options: { port?: number; persist?: string; bindings?: Record<string, string> } = {}) {
  const bundle = await build({
    entryPoints: [`${root}worker/src/index.ts`],
    bundle: true,
    format: "esm",
    target: "es2022",
    write: false,
  });
  const { privateKey } = generateKeyPairSync("ed25519");
  const bindings = {
    DEV_TOKEN: "local-dev-token",
    OPERATOR_KEY: "local-operator-key",
    RECEIPT_KEY: JSON.stringify(privateKey.export({ format: "jwk" })),
    ...options.bindings,
  };
  const mf = new Miniflare(convertV4MiniflareOptions({
    port: options.port,
    host: "127.0.0.1",
    resourcePersistencePath: options.persist,
    workers: [
      {
        modules: true,
        script: bundle.outputFiles[0]!.text,
        compatibilityDate: "2026-09-01",
        d1Databases: { DB: "permit-local" },
        bindings,
      },
    ],
  }));
  const url = await mf.ready;
  const db = await mf.getD1Database("DB");
  const migrated = await db.prepare("SELECT name FROM sqlite_master WHERE name = 'sessions'").first();
  if (!migrated) {
    for (const file of readdirSync(`${root}worker/migrations`).sort()) {
      for (const statement of statements(readFileSync(`${root}worker/migrations/${file}`, "utf8"))) {
        await db.prepare(statement).run();
      }
    }
  }
  return { mf, db, url: url.toString().replace(/\/$/, ""), bindings };
}
