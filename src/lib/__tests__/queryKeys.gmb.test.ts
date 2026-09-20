import { describe, it, expect } from "vitest";
import { qk } from "@/lib/queryKeys";

/**
 * The GMB keys added in Checkpoint 1 (foundation). Only account/location keys exist yet —
 * context/automation/reviews/reply/posts keys are added in later checkpoints. Must be
 * hierarchical and rooted at "gmb" so a mutation can invalidate a whole subtree.
 */
describe("qk gmb* keys", () => {
  it("exposes the account/location keys", () => {
    expect(qk.gmbAccounts).toEqual(["gmb", "accounts"]);
    expect(qk.gmbLocations("acc-1")).toEqual(["gmb", "accounts", "acc-1", "locations"]);
    expect(qk.gmbLocation("loc-1")).toEqual(["gmb", "locations", "loc-1"]);
  });

  it("a different account/location id is always a distinct key", () => {
    expect(qk.gmbLocations("acc-1")).not.toEqual(qk.gmbLocations("acc-2"));
    expect(qk.gmbLocation("loc-1")).not.toEqual(qk.gmbLocation("loc-2"));
  });

  it("roots every gmb key at 'gmb' for subtree invalidation", () => {
    const keys = [qk.gmbAccounts, qk.gmbLocations("acc-1"), qk.gmbLocation("loc-1")];
    for (const key of keys) expect(key[0]).toBe("gmb");
  });
});
