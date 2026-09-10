import { describe, it, expect } from "vitest";
import { isReviewNotFound, reviewErrorMessage, reviewRequestId } from "@/lib/reviewErrors";
import { ApiError } from "@/services/error";

function e(status: number, opts: { code?: string; message?: string; field?: string; requestId?: string } = {}) {
  const errors = opts.code || opts.field ? [{ code: opts.code, field: opts.field, message: opts.message ?? "x" }] : [];
  return new ApiError(status, opts.message ?? "err", errors, opts.requestId ?? null);
}

describe("reviewErrorMessage — §15 owner taxonomy", () => {
  it("404 → not-in-your-account copy", () => {
    expect(reviewErrorMessage(e(404, { code: "NOT_FOUND" }))).toMatch(/in your account/i);
    expect(isReviewNotFound(e(404))).toBe(true);
    expect(isReviewNotFound(e(409))).toBe(false);
  });

  it("409 → refresh-and-retry", () => {
    expect(reviewErrorMessage(e(409, { code: "CONFLICT" }))).toMatch(/changed since you loaded/i);
  });

  it("422 → surfaces the first field message", () => {
    expect(reviewErrorMessage(e(422, { field: "body.name", message: "Give it a name" }))).toBe("Give it a name");
  });

  it("429 → wait a moment", () => {
    expect(reviewErrorMessage(e(429, { code: "RATE_LIMITED" }))).toMatch(/wait a moment/i);
  });

  it("5xx / 502 → temporarily unavailable / server problem", () => {
    expect(reviewErrorMessage(e(502, { code: "EXTERNAL_SERVICE_ERROR" }))).toMatch(/temporarily unavailable/i);
    expect(reviewErrorMessage(e(500))).toMatch(/server had a problem/i);
  });

  it("status 0 → offline", () => {
    expect(reviewErrorMessage(e(0))).toMatch(/offline/i);
  });

  it("non-ApiError → generic connection message", () => {
    expect(reviewErrorMessage(new Error("boom"))).toMatch(/connection/i);
  });

  it("exposes the request id when present", () => {
    expect(reviewRequestId(e(500, { requestId: "req-9" }))).toBe("req-9");
    expect(reviewRequestId("nope")).toBeNull();
  });
});
