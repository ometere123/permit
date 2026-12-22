import { describe, expect, it, vi } from "vitest";
import { orSaved } from "@/src/server/saved";
import { StoreRequestError } from "@/shared/store-client";

vi.mock("server-only", () => ({}));

const failing = (error: unknown) => () => Promise.reject(error);

describe("the saved copy of the exhibits", () => {
  it("is not used while the ledger answers", async () => {
    expect(await orSaved(async () => "live", () => "saved")).toBe("live");
  });

  it("stands in for an outage, a server error or a spent provider quota", async () => {
    for (const error of [new TypeError("fetch failed"), new StoreRequestError("conflict", "down", 500), new StoreRequestError("rate_limited", "busy", 429)]) {
      expect(await orSaved(failing(error), () => "saved")).toBe("saved");
    }
  });

  it("never overrides a refusal, so an unpublished case stays unpublished", async () => {
    const gone = new StoreRequestError("not_found", "That case is not a public exhibit.", 404);
    await expect(orSaved(failing(gone), () => "saved")).rejects.toBe(gone);
  });

  it("passes the failure on when there is no copy", async () => {
    const down = new TypeError("fetch failed");
    await expect(orSaved(failing(down), () => undefined)).rejects.toBe(down);
  });
});
