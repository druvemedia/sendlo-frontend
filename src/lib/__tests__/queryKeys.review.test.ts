import { describe, it, expect } from "vitest";
import { qk } from "@/lib/queryKeys";

/**
 * The review keys added in FRONTEND-1 Scope B (PLAN §12.2). They must be
 * hierarchical and rooted at `"review"` so a mutation can invalidate a whole
 * subtree with a prefix match.
 */
describe("qk review* keys", () => {
  it("exposes the list/detail keys from PLAN §12.2", () => {
    expect(qk.reviewBusinesses).toEqual(["review", "businesses"]);
    expect(qk.reviewBusiness("b1")).toEqual(["review", "businesses", "b1"]);
    expect(qk.reviewLocations("b1")).toEqual([
      "review",
      "businesses",
      "b1",
      "locations",
    ]);
    expect(qk.reviewLocation("l1")).toEqual(["review", "locations", "l1"]);
    expect(qk.reviewCampaigns("l1")).toEqual([
      "review",
      "locations",
      "l1",
      "campaigns",
    ]);
    expect(qk.reviewCampaign("c1")).toEqual(["review", "campaigns", "c1"]);
    expect(qk.reviewCampaignQr("c1", "png")).toEqual([
      "review",
      "campaigns",
      "c1",
      "qr",
      "png",
    ]);
    expect(qk.reviewServiceOfferings("b1")).toEqual([
      "review",
      "businesses",
      "b1",
      "services",
    ]);
    expect(qk.reviewQuestionnaireDrafts("b1", "s1")).toEqual([
      "review",
      "businesses",
      "b1",
      "services",
      "s1",
      "questionnaire-drafts",
    ]);
    expect(qk.reviewQuestionnaireDraft("b1", "s1", "v1")).toEqual([
      "review",
      "businesses",
      "b1",
      "services",
      "s1",
      "questionnaire-drafts",
      "v1",
    ]);
    expect(qk.reviewContext("b1")).toEqual([
      "review",
      "businesses",
      "b1",
      "context",
    ]);
    expect(qk.reviewPublishedQuestionnaire("b1", "s1")).toEqual([
      "review",
      "businesses",
      "b1",
      "services",
      "s1",
      "questionnaire",
    ]);
    expect(qk.reviewCatalog(false)).toEqual(["review", "catalog", false]);
    expect(qk.reviewCatalog(true)).toEqual(["review", "catalog", true]);
  });

  it("GAP-3: the inbox keys include every filter that affects the result", () => {
    expect(qk.reviewInboxReviews("b1", undefined, undefined, undefined, undefined, undefined, 1, 25)).toEqual([
      "review",
      "businesses",
      "b1",
      "reviews",
      "",
      "",
      "",
      "",
      "",
      1,
      25,
    ]);
    expect(qk.reviewInboxFeedback("b1", "c1", "l1", 2, "2026-01-01", "2026-01-31", 3, 10)).toEqual([
      "review",
      "businesses",
      "b1",
      "feedback",
      "c1",
      "l1",
      2,
      "2026-01-01",
      "2026-01-31",
      3,
      10,
    ]);
    // reviews vs feedback never collide even with identical filters.
    expect(qk.reviewInboxReviews("b1", undefined, undefined, undefined, undefined, undefined, 1, 25)).not.toEqual(
      qk.reviewInboxFeedback("b1", undefined, undefined, undefined, undefined, undefined, 1, 25),
    );
    // A different business is a different key — never a stale cross-business hit.
    expect(qk.reviewInboxReviews("b1", undefined, undefined, undefined, undefined, undefined, 1, 25)).not.toEqual(
      qk.reviewInboxReviews("b2", undefined, undefined, undefined, undefined, undefined, 1, 25),
    );
  });

  it("builds a fully-parameterised analytics key with stable empty slots", () => {
    expect(qk.reviewAnalytics("overview", "b1", "all", "last_7_days")).toEqual([
      "review",
      "analytics",
      "overview",
      "b1",
      "all",
      "last_7_days",
      "",
      "",
      "",
    ]);
    expect(
      qk.reviewAnalytics(
        "timeseries",
        "b1",
        "campaign:c1",
        "custom",
        "2026-01-01",
        "2026-02-01",
        "reviews_collected",
      ),
    ).toEqual([
      "review",
      "analytics",
      "timeseries",
      "b1",
      "campaign:c1",
      "custom",
      "2026-01-01",
      "2026-02-01",
      "reviews_collected",
    ]);
  });

  it("roots every review key at 'review' for subtree invalidation", () => {
    const keys = [
      qk.reviewBusinesses,
      qk.reviewBusiness("b1"),
      qk.reviewLocations("b1"),
      qk.reviewLocation("l1"),
      qk.reviewCampaigns("l1"),
      qk.reviewCampaign("c1"),
      qk.reviewCampaignQr("c1", "svg"),
      qk.reviewServiceOfferings("b1"),
      qk.reviewQuestionnaireDrafts("b1", "s1"),
      qk.reviewQuestionnaireDraft("b1", "s1", "v1"),
      qk.reviewContext("b1"),
      qk.reviewAnalytics("funnel", "b1", "all", "last_7_days"),
      qk.reviewPublishedQuestionnaire("b1", "s1"),
      qk.reviewCatalog(false),
      qk.reviewInboxReviews("b1", undefined, undefined, undefined, undefined, undefined, 1, 25),
      qk.reviewInboxFeedback("b1", undefined, undefined, undefined, undefined, undefined, 1, 25),
    ];
    for (const key of keys) expect(key[0]).toBe("review");
  });
});
