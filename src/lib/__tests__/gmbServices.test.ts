import { describe, expect, it } from "vitest";
import { OWNER_SERVICE_NAME_MAX, parseServiceList, serviceSourceLabel } from "@/lib/gmbServices";

describe("parseServiceList (GMB-11G paste a list)", () => {
  it("takes one service per line, trims, collapses whitespace and ignores blank lines", () => {
    expect(parseServiceList("Hair Coloring\n\n   Hair   Spa  \n\nManicure\n").names).toEqual(["Hair Coloring", "Hair Spa", "Manicure"]);
  });

  it("skips case-insensitive duplicates within the paste and reports them", () => {
    const parsed = parseServiceList("Facial\nfacial\nFACIAL\nPedicure");
    expect(parsed.names).toEqual(["Facial", "Pedicure"]);
    expect(parsed.duplicates).toEqual(["facial", "FACIAL"]);
  });

  it("never merges spelling variants", () => {
    expect(parseServiceList("Hair Colour\nHair Coloring").names).toEqual(["Hair Colour", "Hair Coloring"]);
  });

  it("flags names over the limit instead of sending them", () => {
    const long = "x".repeat(OWNER_SERVICE_NAME_MAX + 1);
    const parsed = parseServiceList(`Ok\n${long}`);
    expect(parsed.names).toEqual(["Ok"]);
    expect(parsed.tooLong).toEqual([long]);
  });
});

describe("serviceSourceLabel", () => {
  it("labels each provenance and falls back to the raw value", () => {
    expect(serviceSourceLabel("GOOGLE")).toBe("From your Google Business Profile");
    expect(serviceSourceLabel("OWNER")).toBe("Added by you");
    expect(serviceSourceLabel("BOTH")).toBe("Google + added by you");
    expect(serviceSourceLabel("FUTURE")).toBe("FUTURE");
  });
});
