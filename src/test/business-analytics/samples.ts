import type {
  AnalyticsInsight,
  AnalyticsLocations,
  GmbAutomationAnalytics,
  GoogleKeywords,
  GooglePerformance,
  InstagramAutomationSummary,
  LocationComparison,
  PostsAnalytics,
  QrSummary,
  ReviewsAnalytics,
} from "@/types/businessAnalytics";
import analyticsJson from "./analytics.json";
import gmbJson from "./gmb.json";
import reviewJson from "./review.json";

/**
 * Task 16: answers recorded from the real endpoints (backend branch feature/business-analytics, seeded test data with
 * a fixed clock, 21 December 2026), not written by hand — so the types and screens are checked against what the
 * services send. Three locations: Vashi and Thane with data, Powai with a lost Google connection.
 */
export const LOCATION_IDS = {
  vashi: "11111111-1111-4111-8111-111111111111",
  thane: "22222222-2222-4222-8222-222222222222",
  powai: "33333333-3333-4333-8333-333333333333",
} as const;

export const gmbSamples = gmbJson as unknown as {
  locations: AnalyticsLocations;
  performance: GooglePerformance;
  performanceToday: GooglePerformance;
  performanceOne: GooglePerformance;
  keywords: GoogleKeywords;
  reviews: ReviewsAnalytics;
  posts: PostsAnalytics;
  automation: GmbAutomationAnalytics;
  insights: { insights: AnalyticsInsight[] };
  compareLocations: LocationComparison;
};

export const qrSamples = reviewJson as unknown as { summary: QrSummary; none: QrSummary };

export const instagramSamples = analyticsJson as unknown as {
  summary: InstagramAutomationSummary;
  today: InstagramAutomationSummary;
  none: InstagramAutomationSummary;
};

/** The answer for a path below /api/v1, or undefined if it isn't part of the dashboard. */
export function sampleFor(path: string, search: URLSearchParams): unknown {
  const today = search.get("period") === "today";
  const location = search.get("location_id") ?? search.get("gmb_location_id");
  switch (path) {
    case "/gmb/analytics/locations":
      return gmbSamples.locations;
    case "/gmb/analytics/performance":
      return location ? gmbSamples.performanceOne : today ? gmbSamples.performanceToday : gmbSamples.performance;
    case "/gmb/analytics/keywords":
      return gmbSamples.keywords;
    case "/gmb/analytics/reviews":
      return gmbSamples.reviews;
    case "/gmb/analytics/posts":
      return gmbSamples.posts;
    case "/gmb/analytics/automation":
      return gmbSamples.automation;
    case "/gmb/analytics/insights":
      return gmbSamples.insights;
    case "/gmb/analytics/compare-locations":
      return gmbSamples.compareLocations;
    case "/review/analytics/summary":
      return location === LOCATION_IDS.thane || location === LOCATION_IDS.powai ? qrSamples.none : qrSamples.summary;
    case "/analytics/automation-summary":
      return today ? instagramSamples.today : instagramSamples.summary;
    default:
      return undefined;
  }
}
