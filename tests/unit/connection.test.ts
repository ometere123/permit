import { afterEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/store", () => ({ store: vi.fn() }));
vi.mock("@/src/server/inngest-api", () => {
  class InngestApiError extends Error {
    constructor(readonly status: number) {
      super(`Inngest answered ${status}`);
    }
  }
  return { InngestApiError, inngestApi: api };
});

/** The status line may say "connected" only when Inngest has actually answered. */
async function probeWith(env: Record<string, string>) {
  vi.resetModules();
  vi.stubEnv("INNGEST_DEV", env.INNGEST_DEV ?? "");
  vi.stubEnv("INNGEST_SIGNING_KEY", env.INNGEST_SIGNING_KEY ?? "");
  vi.stubEnv("INNGEST_EVENT_KEY", env.INNGEST_EVENT_KEY ?? "");
  const { probe } = await import("@/src/server/usage");
  const { InngestApiError } = await import("@/src/server/inngest-api");
  return { probe, InngestApiError: InngestApiError as unknown as new (status: number) => Error };
}
const keys = { INNGEST_SIGNING_KEY: "test-signing", INNGEST_EVENT_KEY: "test-event" };

describe("what the site says about Inngest", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    api.mockReset();
  });

  it("says local for a dev server and not configured without keys, asking nobody", async () => {
    expect((await (await probeWith({ INNGEST_DEV: "1" })).probe()).connection).toBe("local");
    expect((await (await probeWith({})).probe()).connection).toBe("not-configured");
    expect(api).not.toHaveBeenCalled();
  });

  it("says connected, with the usage, only after an answer", async () => {
    api.mockResolvedValue({ executions: "120", executionsLimit: "50000" });
    expect(await (await probeWith(keys)).probe()).toEqual({ connection: "connected", usage: { executions: 120, limit: 50000 } });
  });

  it("says unreachable when Inngest does not answer or refuses the key", async () => {
    for (const failure of [new Error("network down"), 401, 500]) {
      const { probe, InngestApiError } = await probeWith(keys);
      api.mockRejectedValue(typeof failure === "number" ? new InngestApiError(failure) : failure);
      expect(await probe()).toEqual({ connection: "unreachable" });
    }
  });

  it("treats a rate-limit reply as an answer, without inventing usage", async () => {
    const { probe, InngestApiError } = await probeWith(keys);
    api.mockRejectedValue(new InngestApiError(429));
    expect(await probe()).toEqual({ connection: "connected" });
  });
});
