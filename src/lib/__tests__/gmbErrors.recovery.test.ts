import { describe, it, expect } from "vitest";
import { LIVE_ACTION_REASON_MESSAGES, gmbErrorMessage, gmbLiveActionMessage } from "@/lib/gmbErrors";
import { ApiError } from "@/services/error";

const SENDLO_UNAVAILABLE = "Sendlo is temporarily unavailable. Please try again shortly.";

function err(status: number, details: Record<string, string>[] = []) {
  return new ApiError(status, "upstream said something internal", details as never, null);
}

describe("GMB-RECOVERY-1: generic 5xx copy does not blame Google", () => {
  it.each([502, 503, 504])("a bare %s says Sendlo is temporarily unavailable", (status) => {
    const message = gmbErrorMessage(err(status, [{ code: "EXTERNAL_SERVICE_ERROR", message: "x" }]));
    expect(message).toBe(SENDLO_UNAVAILABLE);
    expect(message).not.toMatch(/google/i);
    expect(message).not.toContain("upstream said something internal");
  });

  it("500 and other statuses keep their existing copy", () => {
    expect(gmbErrorMessage(err(500))).toMatch(/server had a problem/i);
    expect(gmbErrorMessage(err(0))).toMatch(/offline/i);
    expect(gmbErrorMessage(err(429))).toMatch(/too many requests/i);
  });

  it.each(["GOOGLE_UNAVAILABLE", "GOOGLE_RATE_LIMITED", "GOOGLE_AUTH_FAILED"])(
    "a known Google-specific reason on a 502 keeps its own Google copy (%s)",
    (reason) => {
      expect(gmbLiveActionMessage(err(502, [{ code: "X", message: "x", reason }]))).toBe(LIVE_ACTION_REASON_MESSAGES[reason]);
    },
  );

  it("a 502 with no known reason falls back to the Sendlo copy", () => {
    expect(gmbLiveActionMessage(err(502, [{ code: "X", message: "x", reason: "SOMETHING_NEW" }]))).toBe(SENDLO_UNAVAILABLE);
  });
});
