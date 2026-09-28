import { describe, expect, it } from "vitest";
import { browserTimeZone, listIanaTimeZones, timezoneLabel } from "@/lib/gmbTimezone";

describe("listIanaTimeZones", () => {
  it("returns a real, large IANA zone list (not a tiny hardcoded set)", () => {
    // Deliberately not asserting a specific India zone here: Node's bundled ICU reports the CANONICAL
    // IANA identifier, which can be "Asia/Calcutta" rather than the more commonly known alias
    // "Asia/Kolkata" depending on the runtime's tzdata version — both are real, valid IANA names, so the
    // exact string returned is intentionally left to the runtime rather than pinned in this test.
    const zones = listIanaTimeZones();
    expect(zones.length).toBeGreaterThan(100);
    expect(zones).toContain("America/New_York");
    expect(zones).toContain("UTC");
  });

  it("is sorted", () => {
    const zones = listIanaTimeZones();
    expect(zones).toEqual([...zones].sort());
  });

  it("never computes an offset or DST decision — every entry is a plain zone name string", () => {
    for (const zone of listIanaTimeZones()) {
      expect(typeof zone).toBe("string");
      expect(zone).not.toMatch(/^[+-]\d{2}:\d{2}$/);
    }
  });
});

describe("timezoneLabel", () => {
  it("replaces underscores with spaces and nothing else", () => {
    expect(timezoneLabel("America/Los_Angeles")).toBe("America/Los Angeles");
    expect(timezoneLabel("Asia/Kolkata")).toBe("Asia/Kolkata");
    expect(timezoneLabel("UTC")).toBe("UTC");
  });
});

describe("browserTimeZone", () => {
  it("returns the runtime's own reported zone, never throws", () => {
    expect(() => browserTimeZone()).not.toThrow();
    expect(typeof browserTimeZone()).toBe("string");
  });
});
