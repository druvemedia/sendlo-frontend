import { describe, it, expect } from "vitest";
import {
  GMB_ACCOUNTS_MAX_RETRIES,
  GMB_LOCATIONS_MAX_RETRIES,
  gmbAccountsRetryDelay,
  gmbLocationsRetryDelay,
  retryTransientGmbAccountsRead,
  retryTransientGmbLocationsRead,
} from "@/lib/gmbReadRetry";
import { ApiError } from "@/services/error";

const err = (status: number) => new ApiError(status, "x", [], null);

describe("GMB-RECOVERY-1 read-retry policies (pure)", () => {
  it.each([0, 502, 503, 504])("accounts: a %s is retried, at most twice", (status) => {
    expect(retryTransientGmbAccountsRead(0, err(status))).toBe(true);
    expect(retryTransientGmbAccountsRead(1, err(status))).toBe(true);
    expect(retryTransientGmbAccountsRead(2, err(status))).toBe(false);
    expect(GMB_ACCOUNTS_MAX_RETRIES).toBe(2);
  });

  it.each([0, 502, 503])("locations: a %s is retried exactly once", (status) => {
    expect(retryTransientGmbLocationsRead(0, err(status))).toBe(true);
    expect(retryTransientGmbLocationsRead(1, err(status))).toBe(false);
    expect(GMB_LOCATIONS_MAX_RETRIES).toBe(1);
  });

  it("locations: a 504 is never retried (live Google discovery may already have run)", () => {
    expect(retryTransientGmbLocationsRead(0, err(504))).toBe(false);
  });

  it.each([400, 401, 403, 404, 409, 422, 429, 500, 501])("neither read retries a %s", (status) => {
    expect(retryTransientGmbAccountsRead(0, err(status))).toBe(false);
    expect(retryTransientGmbLocationsRead(0, err(status))).toBe(false);
  });

  it("an application error that is not an ApiError is never retried", () => {
    for (const e of [new TypeError("bug"), new Error("boom"), "string", null, undefined, { status: 502 }]) {
      expect(retryTransientGmbAccountsRead(0, e)).toBe(false);
      expect(retryTransientGmbLocationsRead(0, e)).toBe(false);
    }
  });

  it("backoff is bounded: accounts 1s then 3s, locations a single 3s wait", () => {
    expect([0, 1, 2, 9].map(gmbAccountsRetryDelay)).toEqual([1_000, 3_000, 3_000, 3_000]);
    expect(gmbLocationsRetryDelay()).toBe(3_000);
  });
});
