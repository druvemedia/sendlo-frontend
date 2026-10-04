import { describe, it, expect } from "vitest";
import { ApiError } from "@/services/error";
import {
  isAutoApproved,
  isPostAutomationOn,
  isPostConsentActive,
  isSeriesConsentConflict,
  postAutomationErrorMessage,
} from "@/lib/gmbPostAutomation";
import { buildCreateInput, buildUpdateInput, seriesToFormValues } from "@/lib/gmbPostSeries";
import { makePostAutomation, makePostConsent, makeSeries } from "@/test/gmb-test-utils";

// GMB-12H-2: pure helpers — eligibility always from the backend response.

describe("isPostAutomationOn — only effective_post_mode counts", () => {
  it.each([
    [{ effective_post_mode: "AUTO_SERIES" as const }, true],
    [{ effective_post_mode: "APPROVAL_REQUIRED" as const }, false],
    [null, false],
    [undefined, false],
  ])("%j -> %s", (state, expected) => expect(isPostAutomationOn(state)).toBe(expected));

  it("requested AUTO_SERIES + an active consent is still OFF when the backend says so", () => {
    expect(isPostAutomationOn(makePostAutomation({ post_mode: "AUTO_SERIES", post_automation_consent: makePostConsent() }))).toBe(false);
  });
});

describe("isPostConsentActive", () => {
  it("unrevoked + current version", () => expect(isPostConsentActive(makePostAutomation({ post_automation_consent: makePostConsent() }))).toBe(true));
  it("revoked", () =>
    expect(isPostConsentActive(makePostAutomation({ post_automation_consent: makePostConsent({ revoked_at: "2026-10-04T00:00:00Z" }) }))).toBe(false));
  it("outdated version", () =>
    expect(isPostConsentActive(makePostAutomation({ post_automation_consent: makePostConsent({ consent_text_version: "old" }) }))).toBe(false));
  it("none / unknown state", () => {
    expect(isPostConsentActive(makePostAutomation())).toBe(false);
    expect(isPostConsentActive(undefined)).toBe(false);
  });
});

describe("isAutoApproved", () => {
  it("only AUTOMATION_RULE", () => {
    expect(isAutoApproved({ approved_by: "AUTOMATION_RULE" })).toBe(true);
    expect(isAutoApproved({ approved_by: "OWNER" })).toBe(false);
    expect(isAutoApproved({ approved_by: null })).toBe(false);
    expect(isAutoApproved({})).toBe(false);
  });
});

describe("postAutomationErrorMessage — fixed copy, never the raw server text", () => {
  const err = (status: number, message: string) => new ApiError(status, message, [{ code: "X", message }], null);
  it.each([
    [404, "No active post automation consent exists for this location", /no longer active/i],
    [409, "Grant post automation consent before turning on automatic approval.", /before turning it on/i],
    [409, "Grant post automation consent for this location before turning on automatic approval for a series", /needs active consent/i],
  ])("%i %s", (status, message, copy) => {
    const out = postAutomationErrorMessage(err(status, message));
    expect(out).toMatch(copy);
    expect(out).not.toBe(message);
  });
  it("only the series consent 409 is a consent conflict (a version 409 is not)", () => {
    expect(isSeriesConsentConflict(err(409, "Grant post automation consent for this location before turning on automatic approval for a series"))).toBe(true);
    expect(isSeriesConsentConflict(err(409, "The series was changed by someone else; reload it and try again"))).toBe(false);
    expect(isSeriesConsentConflict(new Error("x"))).toBe(false);
  });
});

describe("series payload builders — approval_mode", () => {
  const values = { ...seriesToFormValues(null, "UTC"), start_date: "2026-11-01" };
  it("MANUAL create omits approval_mode (backend default, older-backend safe)", () => {
    expect("approval_mode" in buildCreateInput(values)).toBe(false);
  });
  it("AUTO create sends approval_mode AUTO", () => {
    expect(buildCreateInput({ ...values, approval_mode: "AUTO" }).approval_mode).toBe("AUTO");
  });
  it("update sends approval_mode only when it changed", () => {
    const series = makeSeries({ version: 7 });
    expect(buildUpdateInput(seriesToFormValues(series, null), series)).toEqual({ version: 7 });
    expect(buildUpdateInput({ ...seriesToFormValues(series, null), approval_mode: "AUTO" }, series)).toEqual({ version: 7, approval_mode: "AUTO" });
    const auto = makeSeries({ version: 8, approval_mode: "AUTO" });
    expect(buildUpdateInput({ ...seriesToFormValues(auto, null), approval_mode: "MANUAL" }, auto)).toEqual({ version: 8, approval_mode: "MANUAL" });
  });
  it("a series response without approval_mode (older backend) reads as MANUAL", () => {
    expect(seriesToFormValues(makeSeries(), null).approval_mode).toBe("MANUAL");
  });
});
