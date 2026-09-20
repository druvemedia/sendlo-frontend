import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  activeLocationStorageKey,
  defaultLocation,
  filterLocations,
  forgetLocationId,
  locationStatusNote,
  pickActiveLocation,
  readRememberedLocationId,
  rememberLocationId,
  uniqueLocations,
} from "@/lib/gmbActiveLocation";
import { makeExpiredLocation, makeLocation } from "@/test/gmb-test-utils";

const loc = (id: string, over = {}) => makeLocation({ id, display_name: `Place ${id}`, enabled: true, ...over });

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("defaultLocation", () => {
  it("prefers the first location that is enabled AND not expired", () => {
    const list = [loc("a", { enabled: false }), makeExpiredLocation({ id: "b", enabled: true }), loc("c"), loc("d")];
    expect(defaultLocation(list)?.id).toBe("c");
  });

  it("otherwise falls back to the first location in the list", () => {
    const list = [loc("a", { enabled: false }), makeExpiredLocation({ id: "b", enabled: true })];
    expect(defaultLocation(list)?.id).toBe("a");
  });

  it("is undefined for an empty list", () => {
    expect(defaultLocation([])).toBeUndefined();
  });
});

describe("pickActiveLocation — URL → remembered → default", () => {
  const list = [loc("a", { enabled: false }), loc("b"), loc("c")];

  it("a valid URL id wins over everything", () => {
    expect(pickActiveLocation(list, { urlId: "c", rememberedId: "a" })).toMatchObject({ source: "url", location: { id: "c" } });
  });

  it("a valid remembered id is used when there is no valid URL id", () => {
    expect(pickActiveLocation(list, { rememberedId: "a" })).toMatchObject({ source: "remembered", location: { id: "a" } });
    expect(pickActiveLocation(list, { urlId: "nope", rememberedId: "c" })).toMatchObject({ source: "remembered", location: { id: "c" } });
  });

  it("an id that is not in the list is never trusted (URL or remembered) — the default is used", () => {
    expect(pickActiveLocation(list, { urlId: "other-accounts-loc", rememberedId: "gone" })).toMatchObject({
      source: "default",
      location: { id: "b" },
    });
  });

  it("identity is the id: a location whose NAME equals a hint is not matched, and order is irrelevant", () => {
    const named = [loc("x", { display_name: "y" }), loc("y", { display_name: "x" })];
    expect(pickActiveLocation(named, { urlId: "y" })?.location.display_name).toBe("x");
    expect(pickActiveLocation(named, { urlId: "1" })?.source).toBe("default"); // an index is not an id
  });

  it("no locations → null", () => {
    expect(pickActiveLocation([], { urlId: "a", rememberedId: "a" })).toBeNull();
  });
});

describe("uniqueLocations", () => {
  it("keeps the first occurrence of each id", () => {
    const out = uniqueLocations([loc("a"), loc("b"), loc("a", { display_name: "dup" })]);
    expect(out.map((l) => l.id)).toEqual(["a", "b"]);
    expect(out[0].display_name).toBe("Place a");
  });
});

describe("filterLocations", () => {
  const list = [
    loc("1", { display_name: "Skyra Unisex Salon — Vashi", address: "Sector 17, Vashi, Navi Mumbai" }),
    loc("2", { display_name: "Skyra Unisex Salon — Nerul", address: "Sector 4, Nerul, Navi Mumbai", primary_category_name: "Hair salon" }),
    makeExpiredLocation({ id: "3" }),
  ];

  it("matches name, address and category, case-insensitively", () => {
    expect(filterLocations(list, "vashi").map((l) => l.id)).toEqual(["1"]);
    expect(filterLocations(list, "NERUL").map((l) => l.id)).toEqual(["2"]);
    expect(filterLocations(list, "hair").map((l) => l.id)).toEqual(["2"]);
  });

  it("every term must match (in any order)", () => {
    expect(filterLocations(list, "navi skyra").map((l) => l.id)).toEqual(["1", "2"]);
    expect(filterLocations(list, "navi vashi").map((l) => l.id)).toEqual(["1"]);
  });

  it("an empty or blank query returns everything; no match returns nothing; null fields are safe", () => {
    expect(filterLocations(list, "  ")).toHaveLength(3);
    expect(filterLocations(list, "zzz")).toEqual([]);
  });
});

describe("locationStatusNote", () => {
  it("marks expired and not-enabled locations; a usable one has no note", () => {
    expect(locationStatusNote(makeExpiredLocation())).toBe("Profile expired");
    expect(locationStatusNote(loc("a", { enabled: false }))).toBe("Not enabled");
    expect(locationStatusNote(loc("a"))).toBeNull();
  });
});

describe("last-used location storage", () => {
  it("is namespaced per Google account", () => {
    expect(activeLocationStorageKey("acc-1")).toBe("sendlo_gmb_active_location_acc-1");
    expect(activeLocationStorageKey("acc-1")).not.toBe(activeLocationStorageKey("acc-2"));
  });

  it("stores only the id, and reads it back for that account only", () => {
    rememberLocationId("acc-1", "loc-9");
    expect(window.localStorage.length).toBe(1);
    expect(window.localStorage.getItem("sendlo_gmb_active_location_acc-1")).toBe("loc-9");
    expect(readRememberedLocationId("acc-1")).toBe("loc-9");
    expect(readRememberedLocationId("acc-2")).toBeNull();
  });

  it("forget removes it", () => {
    rememberLocationId("acc-1", "loc-9");
    forgetLocationId("acc-1");
    expect(readRememberedLocationId("acc-1")).toBeNull();
  });

  it("never throws when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(readRememberedLocationId("acc-1")).toBeNull();
    expect(() => rememberLocationId("acc-1", "x")).not.toThrow();
    expect(() => forgetLocationId("acc-1")).not.toThrow();
  });
});
