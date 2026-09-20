import { describe, it, expect, vi } from "vitest";
import { applyGmbFieldErrors } from "@/lib/gmbFormErrors";
import { ApiError } from "@/services/error";

const known = ["business_name", "enabled"];

describe("applyGmbFieldErrors", () => {
  it("places FastAPI-shape field errors (body.x) on the matching input and reports success", () => {
    const setError = vi.fn();
    const err = new ApiError(422, "Validation error", [{ field: "body.business_name", message: "too odd", type: "x" }], null);
    expect(applyGmbFieldErrors(err, setError, known)).toBe(true);
    expect(setError).toHaveBeenCalledWith("business_name", { type: "server", message: "too odd" });
  });

  it("maps API field names onto form input names via fieldMap", () => {
    const setError = vi.fn();
    const err = new ApiError(422, "x", [{ field: "body.status", message: "bad status" }], null);
    expect(applyGmbFieldErrors(err, setError, known, { status: "enabled" })).toBe(true);
    expect(setError).toHaveBeenCalledWith("enabled", { type: "server", message: "bad status" });
  });

  it("service-level 422 (code, no field) is NOT handled inline → caller shows a banner", () => {
    const setError = vi.fn();
    const err = new ApiError(422, "Invalid", [{ code: "VALIDATION_ERROR", message: "Invalid" }], null);
    expect(applyGmbFieldErrors(err, setError, known)).toBe(false);
    expect(setError).not.toHaveBeenCalled();
  });

  it("a field the form doesn't have is not swallowed (returns false → banner)", () => {
    const setError = vi.fn();
    const err = new ApiError(422, "x", [{ field: "body.mystery", message: "nope" }], null);
    expect(applyGmbFieldErrors(err, setError, known)).toBe(false);
  });

  it("non-422 and non-ApiError are never field errors", () => {
    const setError = vi.fn();
    expect(applyGmbFieldErrors(new ApiError(500, "x", [{ field: "body.business_name", message: "m" }], null), setError, known)).toBe(false);
    expect(applyGmbFieldErrors(new Error("boom"), setError, known)).toBe(false);
    expect(setError).not.toHaveBeenCalled();
  });
});
