import "server-only";
import { getVercelOidcToken } from "@vercel/oidc";
import type { StoreArgs, StoreOp, StoreResult } from "@/shared/contract";
import { callStore } from "@/shared/store-client";

const url = () => {
  const value = process.env.PERMIT_STORE_URL;
  if (!value) throw new Error("PERMIT_STORE_URL is not configured");
  return value.replace(/\/$/, "");
};

/**
 * In production the server proves who it is with the OIDC token Vercel issues
 * to it. Locally a throwaway token is used.
 */
const token = async () => process.env.PERMIT_STORE_TOKEN ?? (await getVercelOidcToken());

export const store = <K extends StoreOp>(op: K, args: StoreArgs<K>): Promise<StoreResult<K>> =>
  callStore({ url: url(), token }, op, args);
