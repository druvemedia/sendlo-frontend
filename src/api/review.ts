import { apiRequest, apiRequestWithMeta } from "@/services/interceptor";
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
  PublishedQuestionnaireResponse,
  ReviewInboxQuery,
  ReviewInboxItem,
  FeedbackInboxItem,
  PagedResult,
  CatalogResponse,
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
 * Every route below is a VERIFIED endpoint — the original set from
 * docs/FRONTEND_REVIEW_COLLECTOR_AUDIT.md §3.2, plus (FRONTEND-7) niche
 * discovery, the owner reviews/feedback inbox, and the published-questionnaire
 * preview, verified against
 * docs/BACKEND_REVIEW_COLLECTOR_GAP3_GAP4_GAP5_CHECKPOINT.md. The Super Admin
 * proxy (GAP-1) lives in `sendlo-admin`, not here.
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

function inboxQuery(q: ReviewInboxQuery): string {
  return toQuery({
    business_id: q.business_id,
    campaign_id: q.campaign_id,
    location_id: q.location_id,
    rating: q.rating != null ? String(q.rating) : undefined,
    date_from: q.date_from,
    date_to: q.date_to,
    page: q.page != null ? String(q.page) : undefined,
    page_size: q.page_size != null ? String(q.page_size) : undefined,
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

  uploadBusinessLogo: (businessId: string, file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return apiRequest<BusinessResponse>(BASE, `/review/businesses/${businessId}/logo`, {
      method: "POST",
      body: formData,
    });
  },

  deleteBusinessLogo: (businessId: string) =>
    apiRequest<BusinessResponse>(BASE, `/review/businesses/${businessId}/logo`, { method: "DELETE" }),

  uploadBusinessWelcomeImage: (businessId: string, file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return apiRequest<BusinessResponse>(BASE, `/review/businesses/${businessId}/welcome-image`, {
      method: "POST",
      body: formData,
    });
  },

  deleteBusinessWelcomeImage: (businessId: string) =>
    apiRequest<BusinessResponse>(BASE, `/review/businesses/${businessId}/welcome-image`, {
      method: "DELETE",
    }),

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

  /* ---------------------------------------------- published questionnaire (GAP-4) */
  /** The LIVE version a new collector session would be pinned to right now.
   * A 404 (no published version yet) is a normal, expected outcome here —
   * callers should check for it, not treat it as a generic failure. */
  getPublishedQuestionnaire: (businessId: string, serviceId: string) =>
    apiRequest<PublishedQuestionnaireResponse>(
      BASE,
      `/review/businesses/${businessId}/services/${serviceId}/questionnaire`,
    ),

  /* --------------------------------------------------- owner inbox (GAP-3) */
  /** `metadata.total` powers pagination — `apiRequest` alone discards it, so
   * this one goes through `apiRequestWithMeta` instead. */
  listReviews: (q: ReviewInboxQuery) =>
    apiRequestWithMeta<ReviewInboxItem[]>(BASE, `/review/reviews${inboxQuery(q)}`).then(
      ({ data, metadata }): PagedResult<ReviewInboxItem> => ({
        items: data,
        meta: {
          page: metadata?.page ?? q.page ?? 1,
          page_size: metadata?.page_size ?? q.page_size ?? data.length,
          total: metadata?.total ?? data.length,
        },
      }),
    ),

  listFeedback: (q: ReviewInboxQuery) =>
    apiRequestWithMeta<FeedbackInboxItem[]>(BASE, `/review/feedback${inboxQuery(q)}`).then(
      ({ data, metadata }): PagedResult<FeedbackInboxItem> => ({
        items: data,
        meta: {
          page: metadata?.page ?? q.page ?? 1,
          page_size: metadata?.page_size ?? q.page_size ?? data.length,
          total: metadata?.total ?? data.length,
        },
      }),
    ),

  /* -------------------------------------------------- niche catalog (GAP-5) */
  getCatalog: (includeInactive = false) =>
    apiRequest<CatalogResponse>(
      BASE,
      `/review/catalog${includeInactive ? "?include_inactive=true" : ""}`,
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
