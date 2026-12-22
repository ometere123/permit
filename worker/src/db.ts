import { canonical, sha256, toHex } from "../../shared/canonical";
import type { StoreErrorCode } from "../../shared/contract";
import { TERMINAL_STATUSES } from "../../shared/domain";

export type Env = {
  DB: D1Database;
  /** Ed25519 private key (JWK) used to sign receipts. */
  RECEIPT_KEY?: string;
  /** Lets the project owner's scripts use a budget separate from visitors'. */
  OPERATOR_KEY?: string;
  OIDC_ISSUER?: string;
  OIDC_AUDIENCE?: string;
  OIDC_SUBJECT?: string;
  DEV_TOKEN?: string;
};

export class StoreError extends Error {
  constructor(
    readonly code: StoreErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export const now = () => Date.now();

export const NOT_TERMINAL = `status NOT IN (${TERMINAL_STATUSES.map((s) => `'${s}'`).join(",")})`;

export const one = <T>(db: D1Database, sql: string, ...args: unknown[]) =>
  db.prepare(sql).bind(...args).first<T>();

export const all = async <T>(db: D1Database, sql: string, ...args: unknown[]) =>
  (await db.prepare(sql).bind(...args).all<T>()).results;

export const run = async (db: D1Database, sql: string, ...args: unknown[]) =>
  (await db.prepare(sql).bind(...args).run()).meta.changes;

/** Atomically takes one unit of a bounded allowance. False when spent. */
export async function take(db: D1Database, key: string, limit: number, expiresAt: number | null = null): Promise<boolean> {
  const row = await one<{ value: number }>(
    db,
    `INSERT INTO counters (key, value, expires_at) VALUES (?1, 1, ?3)
     ON CONFLICT (key) DO UPDATE SET value = value + 1 WHERE counters.value < ?2
     RETURNING value`,
    key,
    limit,
    expiresAt,
  );
  return row !== null;
}

export const spent = async (db: D1Database, key: string) =>
  (await one<{ value: number }>(db, "SELECT value FROM counters WHERE key = ?", key))?.value ?? 0;

export async function signDigest(env: Env, digest: string) {
  const { key, keyId } = await receiptKey(env);
  const signature = await crypto.subtle.sign("Ed25519", key, new TextEncoder().encode(digest));
  return { signature: toHex(signature), keyId };
}

export async function receiptKey(env: Env) {
  if (!env.RECEIPT_KEY) throw new StoreError("conflict", "Receipt signing is not configured");
  const jwk = JSON.parse(env.RECEIPT_KEY) as JsonWebKey & { x: string; d: string };
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "Ed25519" }, false, ["sign"]);
  const publicKey: JsonWebKey = { kty: "OKP", crv: "Ed25519", x: jwk.x };
  const keyId = (await sha256(canonical(publicKey))).slice(0, 16);
  return { key, keyId, publicKey };
}
