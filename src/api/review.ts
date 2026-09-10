import { apiRequest } from "@/services/interceptor";
import { env } from "@/config/env";
import type {
  BusinessResponse,
  BusinessCreateInput,
  BusinessUpdateInput,
  LocationResponse,
  LocationCreateInput,
  LocationUpdateInput,
  CampaignResponse,
  CampaignCreateInput,
  CampaignUpdateInput,
  QrFormat,
  BusinessContextResponse,
  BusinessContextContent,
  BusinessContextVersionResponse,
  BusinessServicesResponse,
  SetBusinessServicesInput,
  QuestionnaireDraftListResponse,
  QuestionnaireDraftResponse,
  GenerateQuestionnaireDraftInput,
  PublishQuestionnaireDraftResponse,
  DiscardQuestionnaireDraftResponse,
  ReviewAnalyticsQuery,
  ReviewAnalyticsTimeseriesQuery,
  ReviewAnalyticsOverview,
  ReviewAnalyticsFunnel,
  ReviewAnalyticsCampaigns,
  ReviewAnalyticsTimeseries,
  ReviewAnalyticsRatings,
  ReviewAnalyticsServices,
} from "@/types/review";

/**
 * Thin endpoint layer for the CONSOLE review surface (`/api/v1/review/*`,
 * creator JWT). Mirrors the shape of `src/api/analytics.ts`: one exported object
 * of tiny functions, each a single `apiRequest` call, no caching or React here
 * (that belongs in `src/hooks/review/*` from FRONTEND-3).
 *
 * Every route below is a VERIFIED endpoint from
 * docs/FRONTEND_REVIEW_COLLECTOR_AUDIT.md §3.2. Nothing here is invented:
 *  - niche discovery (GAP-5), owner reviews/feedback inbox (GAP-3), published
 *    questionnaire preview (GAP-4) and the Super Admin proxy (GAP-1) have NO
 *    endpoint and are intentionally absent.
 */

const BASE = env.reviewApiUrl;

function toQuery(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, value);
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

function analyticsQuery(q: ReviewAnalyticsQuery): string {
  return toQuery({
    business_id: q.business_id,
    campaign_id: q.campaign_id,
    location_id: q.location_id,
    period: q.period,
    date_from: q.date_from,
    date_to: q.date_to,
  });
}

export const review = {
  /* -------------------------------------------------------------- businesses */
  listBusinesses: () => apiRequest<BusinessResponse[]>(BASE, "/review/businesses"),

  getBusiness: (businessId: string) =>
    apiRequest<BusinessResponse>(BASE, `/review/businesses/${businessId}`),

  createBusiness: (input: BusinessCreateInput) =>
    apiRequest<BusinessResponse>(BASE, "/review/businesses", { method: "POST", body: input }),

  updateBusiness: (businessId: string, input: BusinessUpdateInput) =>
    apiRequest<BusinessResponse>(BASE, `/review/businesses/${businessId}`, { method: "PATCH", body: input }),

  deleteBusiness: (businessId: string) =>
    apiRequest<null>(BASE, `/review/businesses/${businessId}`, { method: "DELETE" }),

  /* --------------------------------------------------------------- locations */
  listLocations: (businessId: string) =>
    apiRequest<LocationResponse[]>(BASE, `/review/businesses/${businessId}/locations`),

  getLocation: (locationId: string) =>
    apiRequest<LocationResponse>(BASE, `/review/locations/${locationId}`),

  createLocation: (businessId: string, input: LocationCreateInput) =>
    apiRequest<LocationResponse>(BASE, `/review/businesses/${businessId}/locations`, { method: "POST", body: input }),

  updateLocation: (locationId: string, input: LocationUpdateInput) =>
    apiRequest<LocationResponse>(BASE, `/review/locations/${locationId}`, { method: "PATCH", body: input }),

  deleteLocation: (locationId: string) =>
    apiRequest<null>(BASE, `/review/locations/${locationId}`, { method: "DELETE" }),

  /* --------------------------------------------------------------- campaigns */
  listCampaigns: (locationId: string) =>
    apiRequest<CampaignResponse[]>(BASE, `/review/locations/${locationId}/campaigns`),

  getCampaign: (campaignId: string) =>
    apiRequest<CampaignResponse>(BASE, `/review/campaigns/${campaignId}`),

  createCampaign: (locationId: string, input: CampaignCreateInput) =>
    apiRequest<CampaignResponse>(BASE, `/review/locations/${locationId}/campaigns`, { method: "POST", body: input }),

  updateCampaign: (campaignId: string, input: CampaignUpdateInput) =>
    apiRequest<CampaignResponse>(BASE, `/review/campaigns/${campaignId}`, { method: "PATCH", body: input }),

  activateCampaign: (campaignId: string) =>
    apiRequest<CampaignResponse>(BASE, `/review/campaigns/${campaignId}/activate`, { method: "POST" }),

  deactivateCampaign: (campaignId: string) =>
    apiRequest<CampaignResponse>(BASE, `/review/campaigns/${campaignId}/deactivate`, { method: "POST" }),

  deleteCampaign: (campaignId: string) =>
    apiRequest<null>(BASE, `/review/campaigns/${campaignId}`, { method: "DELETE" }),

  /**
   * Raw PNG/SVG image body — NOT the JSON envelope. Rendered fresh each call,
   * nothing stored server-side. Consumed via `URL.createObjectURL` in QrPanel
   * (FRONTEND-3).
   */
  getCampaignQr: (campaignId: string, format: QrFormat) =>
    apiRequest<Blob>(BASE, `/review/campaigns/${campaignId}/qr?format=${format}`, { responseType: "blob" }),

  /* -------------------------------------------------------- business context */
  getBusinessContext: (businessId: string) =>
    apiRequest<BusinessContextResponse>(BASE, `/review/businesses/${businessId}/context`),

  /** New BUSINESS_OWNER version, auto-activated (history is immutable). */
  saveBusinessContext: (businessId: string, content: BusinessContextContent) =>
    apiRequest<BusinessContextVersionResponse>(BASE, `/review/businesses/${businessId}/context`, {
      method: "POST",
      body: content,
    }),

  activateBusinessContextVersion: (businessId: string, versionId: string) =>
    apiRequest<BusinessContextVersionResponse>(
      BASE,
      `/review/businesses/${businessId}/context/${versionId}/activate`,
      { method: "POST" },
    ),

  /* ------------------------------------------------------ service adopt-list */
  getServiceOfferings: (businessId: string) =>
    apiRequest<BusinessServicesResponse>(BASE, `/review/businesses/${businessId}/services`),

  setServiceOfferings: (businessId: string, input: SetBusinessServicesInput) =>
    apiRequest<BusinessServicesResponse>(BASE, `/review/businesses/${businessId}/services`, {
      method: "PUT",
      body: input,
    }),

  /* --------------------------------------------- per-business questionnaire drafts */
  listQuestionnaireDrafts: (businessId: string, serviceId: string) =>
    apiRequest<QuestionnaireDraftListResponse>(
      BASE,
      `/review/businesses/${businessId}/services/${serviceId}/questionnaire-drafts`,
    ),

  getQuestionnaireDraft: (businessId: string, serviceId: string, versionId: string) =>
    apiRequest<QuestionnaireDraftResponse>(
      BASE,
      `/review/businesses/${businessId}/services/${serviceId}/questionnaire-drafts/${versionId}`,
    ),

  generateQuestionnaireDraft: (
    businessId: string,
    serviceId: string,
    input: GenerateQuestionnaireDraftInput = {},
  ) =>
    apiRequest<QuestionnaireDraftResponse>(
      BASE,
      `/review/businesses/${businessId}/services/${serviceId}/questionnaire-drafts`,
      { method: "POST", body: input },
    ),

  publishQuestionnaireDraft: (businessId: string, serviceId: string, versionId: string) =>
    apiRequest<PublishQuestionnaireDraftResponse>(
      BASE,
      `/review/businesses/${businessId}/services/${serviceId}/questionnaire-drafts/${versionId}/publish`,
      { method: "POST" },
    ),

  discardQuestionnaireDraft: (businessId: string, serviceId: string, versionId: string) =>
    apiRequest<DiscardQuestionnaireDraftResponse>(
      BASE,
      `/review/businesses/${businessId}/services/${serviceId}/questionnaire-drafts/${versionId}/discard`,
      { method: "POST" },
    ),

  /* ---------------------------------------------------- owner analytics (RC-6) */
  analyticsOverview: (q: ReviewAnalyticsQuery) =>
    apiRequest<ReviewAnalyticsOverview>(BASE, `/review/analytics/overview${analyticsQuery(q)}`),

  analyticsFunnel: (q: ReviewAnalyticsQuery) =>
    apiRequest<ReviewAnalyticsFunnel>(BASE, `/review/analytics/funnel${analyticsQuery(q)}`),

  /** `campaigns` accepts `location_id` scoping but not `campaign_id` (audit §3.2). */
  analyticsCampaigns: (q: ReviewAnalyticsQuery) =>
    apiRequest<ReviewAnalyticsCampaigns>(
      BASE,
      `/review/analytics/campaigns${toQuery({
        business_id: q.business_id,
        location_id: q.location_id,
        period: q.period,
        date_from: q.date_from,
        date_to: q.date_to,
      })}`,
    ),

  analyticsTimeseries: (q: ReviewAnalyticsTimeseriesQuery) =>
    apiRequest<ReviewAnalyticsTimeseries>(
      BASE,
      `/review/analytics/timeseries${toQuery({
        business_id: q.business_id,
        campaign_id: q.campaign_id,
        location_id: q.location_id,
        period: q.period,
        date_from: q.date_from,
        date_to: q.date_to,
        metric: q.metric,
      })}`,
    ),

  analyticsRatings: (q: ReviewAnalyticsQuery) =>
    apiRequest<ReviewAnalyticsRatings>(BASE, `/review/analytics/ratings${analyticsQuery(q)}`),

  analyticsServices: (q: ReviewAnalyticsQuery) =>
    apiRequest<ReviewAnalyticsServices>(BASE, `/review/analytics/services${analyticsQuery(q)}`),
};
