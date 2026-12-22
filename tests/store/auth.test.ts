import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyOidc } from "../../worker/src/auth";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const env = {
  OIDC_ISSUER: "https://oidc.example/team",
  OIDC_AUDIENCE: "https://vercel.example/team",
  OIDC_SUBJECT: "owner:team:project:permit:environment:production",
};
const jwks = { keys: [{ ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256" }] };
const fetcher = (async () => new Response(JSON.stringify(jwks))) as typeof fetch;
const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

const token = (claims: Record<string, unknown> = {}, header: Record<string, unknown> = {}) => {
  const body = `${b64({ alg: "RS256", kid: "k1", ...header })}.${b64({
    iss: env.OIDC_ISSUER,
    aud: env.OIDC_AUDIENCE,
    sub: env.OIDC_SUBJECT,
    exp: Math.floor(Date.now() / 1000) + 300,
    ...claims,
  })}`;
  return `${body}.${sign("RSA-SHA256", Buffer.from(body), privateKey).toString("base64url")}`;
};

describe("service authentication", () => {
  it("accepts a token for exactly this project and environment", async () => {
    expect(await verifyOidc(token(), env, fetcher)).toBe(true);
  });

  it.each([
    ["another project", { sub: "owner:team:project:other:environment:production" }],
    ["a preview deployment", { sub: "owner:team:project:permit:environment:preview" }],
    ["another team", { iss: "https://oidc.example/other" }],
    ["another audience", { aud: "https://vercel.example/other" }],
    ["an expired token", { exp: 1 }],
  ])("refuses %s", async (_name, claims) => {
    expect(await verifyOidc(token(claims), env, fetcher)).toBe(false);
  });

  it("refuses unsigned, altered and unconfigured tokens", async () => {
    const good = token();
    expect(await verifyOidc(`${good.slice(0, -6)}AAAAAA`, env, fetcher)).toBe(false);
    expect(await verifyOidc(token({}, { alg: "none" }), env, fetcher)).toBe(false);
    expect(await verifyOidc("not.a.token", env, fetcher)).toBe(false);
    expect(await verifyOidc(good, {}, fetcher)).toBe(false);
  });
});
