/**
 * Only PERMIT's own server may call this Worker.
 *
 * In production it presents the OIDC token Vercel issues to each function, so
 * there is no shared secret to leak. The Worker checks the signature against
 * Vercel's published keys and requires the exact project and environment.
 * Local development uses a throwaway bearer token instead.
 */
export type AuthEnv = {
  OIDC_ISSUER?: string;
  OIDC_AUDIENCE?: string;
  OIDC_SUBJECT?: string;
  DEV_TOKEN?: string;
};

type Jwk = JsonWebKey & { kid?: string };

let cachedKeys: { issuer: string; at: number; keys: Jwk[] } | null = null;

const decode = (part: string) => {
  const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0));
};
const json = (part: string) => JSON.parse(new TextDecoder().decode(decode(part)));

export async function safeEqual(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all(
    [a, b].map(async (v) => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(v)))),
  );
  let diff = 0;
  for (let i = 0; i < x!.length; i++) diff |= x![i]! ^ y![i]!;
  return diff === 0;
}

async function keysFor(issuer: string, fetcher: typeof fetch, refresh: boolean): Promise<Jwk[]> {
  if (!refresh && cachedKeys && cachedKeys.issuer === issuer && Date.now() - cachedKeys.at < 3_600_000) {
    return cachedKeys.keys;
  }
  const res = await fetcher(`${issuer}/.well-known/jwks`);
  if (!res.ok) throw new Error(`jwks ${res.status}`);
  const body = (await res.json()) as { keys: Jwk[] };
  cachedKeys = { issuer, at: Date.now(), keys: body.keys };
  return body.keys;
}

export async function verifyOidc(
  token: string,
  env: AuthEnv,
  fetcher: typeof fetch = fetch,
  now = Date.now(),
): Promise<boolean> {
  const { OIDC_ISSUER: issuer, OIDC_AUDIENCE: audience, OIDC_SUBJECT: subject } = env;
  if (!issuer || !audience || !subject) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  try {
    const header = json(parts[0]!);
    const claims = json(parts[1]!);
    if (header.alg !== "RS256") return false;
    if (claims.iss !== issuer || claims.aud !== audience || claims.sub !== subject) return false;
    const seconds = Math.floor(now / 1000);
    if (typeof claims.exp !== "number" || claims.exp < seconds) return false;
    if (typeof claims.nbf === "number" && claims.nbf > seconds + 60) return false;

    let jwk = (await keysFor(issuer, fetcher, false)).find((k) => k.kid === header.kid);
    jwk ??= (await keysFor(issuer, fetcher, true)).find((k) => k.kid === header.kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    return await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      decode(parts[2]!),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
    );
  } catch {
    return false;
  }
}

export async function authorise(request: Request, env: AuthEnv): Promise<boolean> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return false;
  if (env.DEV_TOKEN && (await safeEqual(token, env.DEV_TOKEN))) return true;
  return verifyOidc(token, env);
}
