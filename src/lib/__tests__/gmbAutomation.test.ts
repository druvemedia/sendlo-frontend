import { describe, it, expect } from "vitest";
import {
  GMB_AUTOMATION_DEFAULTS,
  buildAutomationInput,
  isDefaultAutomation,
  sameAutomation,
  settingsToFormValues,
} from "@/lib/gmbAutomation";
import { makeAutomation } from "@/test/gmb-test-utils";

describe("gmbAutomation helpers", () => {
  it("the defaults are the contract's: ENABLED, 3–5", () => {
    expect(GMB_AUTOMATION_DEFAULTS).toEqual({
      status: "AUTOMATION_ENABLED",
      auto_reply_min_rating: 3,
      auto_reply_max_rating: 5,
    });
  });

  it("buildAutomationInput always returns all three fields", () => {
    const input = buildAutomationInput(settingsToFormValues(makeAutomation()));
    expect(input).toEqual({ status: "AUTOMATION_DISABLED", auto_reply_min_rating: 2, auto_reply_max_rating: 4 });
    expect(Object.keys(input).sort()).toEqual(["auto_reply_max_rating", "auto_reply_min_rating", "status"]);
  });

  it("round-trips enabled <-> status", () => {
    expect(settingsToFormValues(makeAutomation({ status: "AUTOMATION_ENABLED" })).enabled).toBe(true);
    expect(buildAutomationInput({ enabled: true, auto_reply_min_rating: 1, auto_reply_max_rating: 2 }).status).toBe(
      "AUTOMATION_ENABLED",
    );
  });

  it("isDefaultAutomation is true only for the exact default object", () => {
    expect(isDefaultAutomation({ ...GMB_AUTOMATION_DEFAULTS })).toBe(true);
    expect(isDefaultAutomation({ ...GMB_AUTOMATION_DEFAULTS, status: "AUTOMATION_DISABLED" })).toBe(false);
    expect(isDefaultAutomation({ ...GMB_AUTOMATION_DEFAULTS, auto_reply_min_rating: 2 })).toBe(false);
    expect(isDefaultAutomation({ ...GMB_AUTOMATION_DEFAULTS, auto_reply_max_rating: 4 })).toBe(false);
  });

  it("sameAutomation ignores extra server fields and treats NaN as different", () => {
    const s = makeAutomation();
    expect(sameAutomation(buildAutomationInput(settingsToFormValues(s)), s)).toBe(true);
    expect(
      sameAutomation(buildAutomationInput({ enabled: false, auto_reply_min_rating: NaN, auto_reply_max_rating: 4 }), s),
    ).toBe(false);
  });
});
