import { describe, it, expect } from "vitest";
import {
  businessStatusLabel,
  canActOnLocation,
  isLocationVerified,
  isProfileExpired,
  locationTitle,
} from "@/lib/gmbLocation";
import { formatRegularHours } from "@/components/gmb/format";
import { makeExpiredLocation, makeLocation } from "@/test/gmb-test-utils";

describe("businessStatusLabel — open string, label lookup with raw fallback", () => {
  it("maps the values the contract lists", () => {
    expect(businessStatusLabel("OPEN")).toBe("Open");
    expect(businessStatusLabel("CLOSED_PERMANENTLY")).toBe("Permanently closed");
    expect(businessStatusLabel("CLOSED_TEMPORARILY")).toBe("Temporarily closed");
  });

  it("returns an unknown / future Google value verbatim instead of throwing or blanking", () => {
    expect(businessStatusLabel("SOME_FUTURE_STATUS")).toBe("SOME_FUTURE_STATUS");
  });

  it("does not resolve inherited object keys as labels", () => {
    expect(businessStatusLabel("constructor")).toBe("constructor");
    expect(businessStatusLabel("toString")).toBe("toString");
  });

  it("null / empty → null", () => {
    expect(businessStatusLabel(null)).toBeNull();
    expect(businessStatusLabel("")).toBeNull();
  });
});

describe("is_verified is tri-state; null gates exactly like false", () => {
  it("only true is verified", () => {
    expect(isLocationVerified({ is_verified: true })).toBe(true);
    expect(isLocationVerified({ is_verified: false })).toBe(false);
    expect(isLocationVerified({ is_verified: null })).toBe(false);
  });

  it("canActOnLocation requires enabled + verified + not expired", () => {
    const ok = makeLocation({ enabled: true, is_verified: true, profile_sync_status: "OK" });
    expect(canActOnLocation(ok)).toBe(true);
    expect(canActOnLocation({ ...ok, is_verified: null })).toBe(false);
    expect(canActOnLocation({ ...ok, is_verified: false })).toBe(false);
    expect(canActOnLocation({ ...ok, enabled: false })).toBe(false);
    expect(canActOnLocation({ ...ok, profile_sync_status: "EXPIRED" })).toBe(false);
  });
});

describe("expired locations", () => {
  it("isProfileExpired keys off profile_sync_status only", () => {
    expect(isProfileExpired({ profile_sync_status: "EXPIRED" })).toBe(true);
    expect(isProfileExpired({ profile_sync_status: "OK" })).toBe(false);
  });

  it("locationTitle is never blank", () => {
    expect(locationTitle(makeLocation())).toBe("Acme Coffee");
    expect(locationTitle(makeExpiredLocation())).toBe("Location profile expired");
    expect(locationTitle(makeLocation({ display_name: null }))).toBe("Unnamed location");
  });
});

describe("formatRegularHours — defensive over Google's raw structure", () => {
  it("renders recognised periods", () => {
    const lines = formatRegularHours({
      periods: [{ openDay: "MONDAY", openTime: { hours: 9 }, closeDay: "MONDAY", closeTime: { hours: 17, minutes: 30 } }],
    });
    expect(lines).toEqual(["Mon 09:00–17:30"]);
  });

  it("returns null for null, an unrecognised shape, or unusable periods", () => {
    expect(formatRegularHours(null)).toBeNull();
    expect(formatRegularHours({ weird: true })).toBeNull();
    expect(formatRegularHours({ periods: [{ nope: 1 }, null, "x"] })).toBeNull();
  });
});
