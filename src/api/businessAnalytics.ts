import { apiRequest } from "@/services/interceptor";
import { env } from "@/config/env";
import type { LocationResponse } from "@/types/review";
import type {
  AnalyticsInsight,
  AnalyticsLocations,
  AnalyticsRange,
  GmbAutomationAnalytics,
  GoogleKeywords,
  GooglePerformance,
  InstagramAutomationSummary,
  LocationComparison,
  PostsAnalytics,
  QrSummary,
  ReviewsAnalytics,
} from "@/types/businessAnalytics";

/** Each service reports its own data; the dashboard puts them side by side and never adds them up. */

function query(range: AnalyticsRange | null, extra: Record<string, string | undefined> = {}): string {
  const sp = new URLSearchParams();
  if (range) {
    sp.set("period", range.period);
    sp.set("compare", range.compare);
    if (range.period === "custom") {
      if (range.dateFrom) sp.set("date_from", range.dateFrom);
      if (range.dateTo) sp.set("date_to", range.dateTo);
    }
  }
  for (const [key, value] of Object.entries(extra)) if (value) sp.set(key, value);
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

const google = <T>(path: string, range: AnalyticsRange | null, extra?: Record<string, string | undefined>) =>
  apiRequest<T>(env.gmbApiUrl, `/gmb/analytics/${path}${query(range, extra)}`);

export const businessAnalytics = {
  getLocations: () => google<AnalyticsLocations>("locations", null),
  getPerformance: (range: AnalyticsRange, locationId?: string) =>
    google<GooglePerformance>("performance", range, { location_id: locationId }),
  getKeywords: (locationId?: string, month?: string) =>
    google<GoogleKeywords>("keywords", null, { location_id: locationId, month }),
  getReviews: (range: AnalyticsRange, locationId?: string) =>
    google<ReviewsAnalytics>("reviews", range, { location_id: locationId }),
  getPosts: (range: AnalyticsRange, locationId?: string) => google<PostsAnalytics>("posts", range, { location_id: locationId }),
  getAutomation: (range: AnalyticsRange, locationId?: string) =>
    google<GmbAutomationAnalytics>("automation", range, { location_id: locationId }),
  getInsights: (range: AnalyticsRange, locationId?: string) =>
    google<{ insights: AnalyticsInsight[] }>("insights", range, { location_id: locationId }),
  compareLocations: (range: AnalyticsRange) => google<LocationComparison>("compare-locations", range),

  getQrSummary: (range: AnalyticsRange, gmbLocationId?: string) =>
    apiRequest<QrSummary>(env.reviewApiUrl, `/review/analytics/summary${query(range, { gmb_location_id: gmbLocationId })}`),
  /** null removes the link. The server checks that both locations belong to the signed-in owner. */
  linkGoogleLocation: (locationId: string, gmbLocationId: string | null) =>
    apiRequest<LocationResponse>(env.reviewApiUrl, `/review/locations/${locationId}/google-location`, {
      method: "PUT",
      body: { gmb_location_id: gmbLocationId },
    }),

  getInstagramSummary: (range: AnalyticsRange) =>
    apiRequest<InstagramAutomationSummary>(env.analyticsApiUrl, `/analytics/automation-summary${query(range)}`),
};
