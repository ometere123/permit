import "server-only";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import type { Actor } from "@/shared/contract";
import { StoreRequestError } from "@/shared/store-client";

export class Refusal extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const BODY_LIMIT = 2048;
export const cookieName = (sessionId: string) => `permit_s_${sessionId}`;

export const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** Wraps a route so every failure is a plain JSON refusal with no internals. */
export function handle<C>(work: (req: Request, context: C) => Promise<Response>) {
  return async (req: Request, context: C): Promise<Response> => {
    try {
      return await work(req, context);
    } catch (error) {
      if (error instanceof Refusal) return reply({ error: error.message, code: error.code }, error.status);
      if (error instanceof StoreRequestError && error.status < 500) {
        return reply({ error: error.message, code: error.code }, error.status);
      }
      console.error("request failed", (error as Error).name, (error as Error).message);
      return reply({ error: "The Department could not confirm that. Check the file before trying again.", code: "unavailable" }, 503);
    }
  };
}

/** A same-origin JSON body no larger than a paragraph. */
export async function body(req: Request): Promise<Record<string, unknown>> {
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) {
    throw new Refusal(403, "forbidden", "Cross-site requests are not accepted.");
  }
  if (!req.headers.get("content-type")?.startsWith("application/json")) {
    throw new Refusal(415, "invalid", "Send JSON.");
  }
  if (Number(req.headers.get("content-length") ?? 0) > BODY_LIMIT) {
    throw new Refusal(413, "invalid", "That request is too large.");
  }
  const text = await req.text();
  if (Buffer.byteLength(text) > BODY_LIMIT) throw new Refusal(413, "invalid", "That request is too large.");
  try {
    const value: unknown = JSON.parse(text || "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch {
    throw new Refusal(400, "invalid", "That is not a JSON object.");
  }
}

export const isId = (value: unknown, prefix: string): value is string =>
  typeof value === "string" && new RegExp(`^${prefix}_[a-f0-9]{8,64}$`).test(value);

export function id(value: unknown, prefix: string): string {
  if (!isId(value, prefix)) throw new Refusal(400, "invalid", "That identifier is not one of ours.");
  return value;
}

export function integer(value: unknown): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) throw new Refusal(400, "invalid", "Expected a whole number.");
  return value as number;
}

/**
 * The guest's token travels in an HttpOnly cookie (browsers) or a bearer header
 * (the scenario runner). The store checks it against the desk on every call.
 */
export async function actor(req: Request, sessionId: unknown): Promise<Actor> {
  const desk = id(sessionId, "ses");
  const bearer = req.headers.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  const token = bearer ?? (await cookies()).get(cookieName(desk))?.value;
  if (!token) throw new Refusal(401, "unauthorized", "This desk is not yours. Open your own from the front page.");
  return { sessionId: desk, token };
}

/** A daily, salted fingerprint for rate limits. The address is never stored. */
export function addressKey(req: Request): string {
  const address = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const day = new Date().toISOString().slice(0, 10);
  return createHash("sha256")
    .update(`${day}:${address}:${process.env.INNGEST_SIGNING_KEY ?? "local"}`)
    .digest("hex")
    .slice(0, 32);
}

export const operatorKey = (req: Request) => req.headers.get("x-permit-operator")?.slice(0, 128) || undefined;
