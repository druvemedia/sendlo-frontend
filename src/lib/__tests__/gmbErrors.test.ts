import { describe, it, expect } from "vitest";
import { isGmbNotFound, gmbErrorMessage, gmbRequestId } from "@/lib/gmbErrors";
import { ApiError } from "@/services/error";

function e(status: number, opts: { code?: string; message?: string; field?: string; requestId?: string } = {}) {
  const errors = opts.code || opts.field ? [{ code: opts.code, field: opts.field, message: opts.message ?? "x" }] : [];
  return new ApiError(status, opts.message ?? "err", errors, opts.requestId ?? null);
}

describe("gmbErrorMessage — contract §16 UX taxonomy", () => {
  it("404 → not-found copy, no permission-denied branch (contract §3: ownership mismatches are 404)", () => {
    expect(gmbErrorMessage(e(404, { code: "NOT_FOUND" }))).toMatch(/couldn't find/i);
    expect(isGmbNotFound(e(404))).toBe(true);
    expect(isGmbNotFound(e(409))).toBe(false);
  });

  it("409 → surfaces the backend's own message (state-machine violations carry their own copy)", () => {
    expect(gmbErrorMessage(e(409, { message: "This reply must be approved before it can be published" }))).toBe(
      "This reply must be approved before it can be published",
    );
  });

  it("409 with no message falls back to generic conflict copy", () => {
    expect(gmbErrorMessage(new ApiError(409, "", [], null))).toMatch(/conflicts with the current state/i);
  });

  it("422 → surfaces the first field message (FastAPI-level shape)", () => {
    expect(gmbErrorMessage(e(422, { field: "body.cta_url", message: "cta_url must start with http(s)://" }))).toBe(
      "cta_url must start with http(s)://",
    );
  });

  it("429 → fixed wait copy, never references a Retry-After delay", () => {
    const msg = gmbErrorMessage(e(429, { code: "RATE_LIMITED" }));
    expect(msg).toMatch(/wait a moment/i);
    expect(msg).not.toMatch(/retry-after/i);
  });

  it("502/503/504 → temporarily unavailable; 500 → generic server problem", () => {
    expect(gmbErrorMessage(e(502, { code: "EXTERNAL_SERVICE_ERROR" }))).toMatch(/temporarily unavailable/i);
    expect(gmbErrorMessage(e(500))).toMatch(/server had a problem/i);
  });

  it("status 0 → offline", () => {
    expect(gmbErrorMessage(e(0))).toMatch(/offline/i);
  });

  it("non-ApiError → generic connection message", () => {
    expect(gmbErrorMessage(new Error("boom"))).toMatch(/connection/i);
  });

  it("exposes the request id when present", () => {
    expect(gmbRequestId(e(500, { requestId: "req-9" }))).toBe("req-9");
    expect(gmbRequestId("nope")).toBeNull();
  });
});
