import { describe, it, expect } from "vitest";
import { qk } from "@/lib/queryKeys";

describe("qk gmb settings keys (Checkpoint 3)", () => {
  it("context and automation are separate keys under the same location", () => {
    expect(qk.gmbContext("loc-1")).toEqual(["gmb", "locations", "loc-1", "context"]);
    expect(qk.gmbAutomation("loc-1")).toEqual(["gmb", "locations", "loc-1", "automation"]);
    expect(qk.gmbContext("loc-1")).not.toEqual(qk.gmbAutomation("loc-1"));
  });

  it("neither is the discovery-list key, so settings writes can never touch discovery", () => {
    expect(qk.gmbContext("loc-1")).not.toEqual(qk.gmbLocations("acc-1"));
    expect(qk.gmbAutomation("loc-1")).not.toEqual(qk.gmbLocations("acc-1"));
    expect(qk.gmbLocations("acc-1").slice(0, 2)).toEqual(["gmb", "accounts"]);
  });

  it("a different location is a different key", () => {
    expect(qk.gmbContext("a")).not.toEqual(qk.gmbContext("b"));
    expect(qk.gmbAutomation("a")).not.toEqual(qk.gmbAutomation("b"));
  });
});
