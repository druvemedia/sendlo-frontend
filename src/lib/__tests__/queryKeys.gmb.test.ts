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

/**
 * Location safety: every query whose data belongs to ONE location carries that location's id in its key, so
 * location A's cached data can never be returned for location B. (Review / post / reply keys are keyed by
 * their own globally-unique ids and are only ever rendered after a `gmb_location_id` ownership check.)
 */
describe("qk gmb* location-scoped keys carry the location id", () => {
  const scoped = (loc: string) => ({
    context: qk.gmbContext(loc),
    automation: qk.gmbAutomation(loc),
    reviewsAll: qk.gmbReviewsAll(loc),
    reviews: qk.gmbReviews(loc, 1, 20),
    postsAll: qk.gmbPostsAll(loc),
    posts: qk.gmbPosts(loc, 1, 20),
    profile: qk.gmbLocation(loc),
  });

  it("puts the id at position 2 of the key (the hooks' placeholder guard relies on it)", () => {
    for (const [name, key] of Object.entries(scoped("loc-1"))) {
      expect(key[0], name).toBe("gmb");
      expect(key[1], name).toBe("locations");
      expect(key[2], name).toBe("loc-1");
    }
  });

  it("two locations never share a key", () => {
    const a = scoped("loc-1");
    const b = scoped("loc-2");
    for (const name of Object.keys(a) as (keyof typeof a)[]) expect(a[name], name).not.toEqual(b[name]);
  });

  it("the per-location 'all' keys are prefixes of that location's page keys only", () => {
    const isPrefix = (prefix: readonly unknown[], key: readonly unknown[]) => prefix.every((p, i) => key[i] === p);
    expect(isPrefix(qk.gmbReviewsAll("loc-1"), qk.gmbReviews("loc-1", 2, 20))).toBe(true);
    expect(isPrefix(qk.gmbReviewsAll("loc-1"), qk.gmbReviews("loc-2", 2, 20))).toBe(false);
    expect(isPrefix(qk.gmbPostsAll("loc-1"), qk.gmbPosts("loc-1", 2, 20))).toBe(true);
    expect(isPrefix(qk.gmbPostsAll("loc-1"), qk.gmbPosts("loc-2", 2, 20))).toBe(false);
  });

  it("discovery is keyed by Google account, so one account's locations are never another's", () => {
    expect(qk.gmbLocations("acc-1")).toContain("acc-1");
    expect(qk.gmbLocations("acc-1")).not.toEqual(qk.gmbLocations("acc-2"));
  });
});
