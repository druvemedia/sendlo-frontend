import { describe, it, expect } from "vitest";
import {
  ANALYTICS_MAX_RANGE_DAYS,
  analyticsRangeError,
  rangeDays,
} from "@/hooks/review/useReviewAnalytics";
import { REVIEW_TIMESERIES_METRICS } from "@/types/review";

describe("analytics range guard (O-10)", () => {
  it("no error for preset periods regardless of dates", () => {
    expect(analyticsRangeError({ period: "last_7_days" })).toBeNull();
    expect(analyticsRangeError({ period: "last_30_days", dateFrom: "2000-01-01" })).toBeNull();
  });

  it("custom range needs both dates", () => {
    expect(analyticsRangeError({ period: "custom" })).toMatch(/start and end/i);
    expect(analyticsRangeError({ period: "custom", dateFrom: "2026-01-01" })).toMatch(/start and end/i);
  });

  it("rejects an inverted range", () => {
    expect(
      analyticsRangeError({ period: "custom", dateFrom: "2026-02-01", dateTo: "2026-01-01" }),
    ).toMatch(/on or before/i);
  });

  it("blocks > 366 days with the API's exact message", () => {
    const err = analyticsRangeError({
      period: "custom",
      dateFrom: "2025-01-01",
      dateTo: "2026-06-01",
    });
    expect(err).toBe(`Date range must be ${ANALYTICS_MAX_RANGE_DAYS} days or fewer`);
  });

  it("allows exactly 366 inclusive days", () => {
    // 2024 is a leap year: Jan 1 → Dec 31 = 366 days inclusive.
    expect(rangeDays("2024-01-01", "2024-12-31")).toBe(366);
    expect(
      analyticsRangeError({ period: "custom", dateFrom: "2024-01-01", dateTo: "2024-12-31" }),
    ).toBeNull();
  });

  it("rangeDays is null when a date is missing/invalid", () => {
    expect(rangeDays(undefined, "2026-01-01")).toBeNull();
    expect(rangeDays("nope", "2026-01-01")).toBeNull();
  });
});

describe("REVIEW_TIMESERIES_METRICS is pinned to the backend frozenset", () => {
  it("matches review-service analytics_service.py TIMESERIES_METRICS exactly", () => {
    // Doc-synced constant (chosen over fetch-and-parse-the-422). If the backend
    // set changes this test fails and forces a review.
    expect([...REVIEW_TIMESERIES_METRICS].sort()).toEqual(
      [
        "google_redirects",
        "private_feedback",
        "reviews_collected",
        "reviews_copied",
        "reviews_generated",
        "sessions_rated",
        "sessions_started",
      ].sort(),
    );
  });
});
