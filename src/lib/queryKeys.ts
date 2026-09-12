import type { Period } from "@/types/analytics";

export const qk = {
  me: ["me"] as const,
  sessions: ["sessions"] as const,
  loginHistory: ["loginHistory"] as const,
  instagramStatus: ["instagramStatus"] as const,
  instagramAccounts: ["instagramAccounts"] as const,
  automations: ["automations"] as const,
  builderOptions: ["automation", "builder-options"] as const,
  automationWorkflow: (automationId: string) => ["automation", "workflow", automationId] as const,
  automationMediaStatus: (mediaIds: string[]) => ["automation", "media-status", ...mediaIds.sort()] as const,
  messageTemplates: ["automation", "templates", "list"] as const,
  messageTemplate: (id: string) => ["automation", "templates", "detail", id] as const,
  instagramMedia: (accountId: string, offset: number) => ["instagram", "media", accountId, offset] as const,
  instagramMediaDetail: (mediaId: string) => ["instagram", "media", "detail", mediaId] as const,
  plans: ["plans"] as const,
  currentPlan: ["currentPlan"] as const,
  billingStatus: ["billingStatus"] as const,
  subscription: ["subscription"] as const,
  payments: ["payments"] as const,
  invoices: ["invoices"] as const,
  analyticsOverview: (period: Period, dateFrom?: string, dateTo?: string) =>
    ["analytics", "overview", period, dateFrom ?? "", dateTo ?? ""] as const,
  analyticsMessaging: (period: Period, dateFrom?: string, dateTo?: string, channelAccountId?: string) =>
    ["analytics", "messaging", period, dateFrom ?? "", dateTo ?? "", channelAccountId ?? ""] as const,
  analyticsEngagement: (period: Period, dateFrom?: string, dateTo?: string) =>
    ["analytics", "engagement", period, dateFrom ?? "", dateTo ?? ""] as const,
  analyticsAutomation: (period: Period, dateFrom?: string, dateTo?: string) =>
    ["analytics", "automation", period, dateFrom ?? "", dateTo ?? ""] as const,
  analyticsFollowers: (period: Period, dateFrom?: string, dateTo?: string) =>
    ["analytics", "followers", period, dateFrom ?? "", dateTo ?? ""] as const,
  analyticsContent: (period: Period, dateFrom?: string, dateTo?: string) =>
    ["analytics", "content", period, dateFrom ?? "", dateTo ?? ""] as const,
  analyticsConversions: (period: Period, dateFrom?: string, dateTo?: string) =>
    ["analytics", "conversions", period, dateFrom ?? "", dateTo ?? ""] as const,
  analyticsMetricDefinitions: ["analytics", "metric-definitions"] as const,
  usageSummary: ["usage", "summary"] as const,
  notifications: (page: number) => ["notifications", "list", page] as const,
  notificationUnreadCount: ["notifications", "unread-count"] as const,
  notificationPreferences: ["notifications", "preferences"] as const,

  // Review Collector — console surface (PLAN §12.2). Hierarchical so a mutation can
  // invalidate a whole subtree (`["review", "businesses", id]`) or the domain root
  // (`["review"]`). Consumed by `src/hooks/review/*` from FRONTEND-3.
  reviewBusinesses: ["review", "businesses"] as const,
  reviewBusiness: (businessId: string) => ["review", "businesses", businessId] as const,
  reviewLocations: (businessId: string) => ["review", "businesses", businessId, "locations"] as const,
  reviewLocation: (locationId: string) => ["review", "locations", locationId] as const,
  reviewCampaigns: (locationId: string) => ["review", "locations", locationId, "campaigns"] as const,
  reviewCampaign: (campaignId: string) => ["review", "campaigns", campaignId] as const,
  reviewCampaignQr: (campaignId: string, format: "png" | "svg") =>
    ["review", "campaigns", campaignId, "qr", format] as const,
  reviewServiceOfferings: (businessId: string) => ["review", "businesses", businessId, "services"] as const,
  reviewQuestionnaireDrafts: (businessId: string, serviceId: string) =>
    ["review", "businesses", businessId, "services", serviceId, "questionnaire-drafts"] as const,
  reviewQuestionnaireDraft: (businessId: string, serviceId: string, versionId: string) =>
    ["review", "businesses", businessId, "services", serviceId, "questionnaire-drafts", versionId] as const,
  reviewContext: (businessId: string) => ["review", "businesses", businessId, "context"] as const,
  reviewAnalytics: (
    kind: string,
    businessId: string,
    scope: string,
    period: string,
    from?: string,
    to?: string,
    metric?: string,
  ) =>
    ["review", "analytics", kind, businessId, scope, period, from ?? "", to ?? "", metric ?? ""] as const,

  // GAP-4: the live/published questionnaire for a (business, service) — a
  // separate key from `reviewQuestionnaireDraft*` (a different resource, not
  // just a different id), so publishing a draft can invalidate one without
  // disturbing the other's cache.
  reviewPublishedQuestionnaire: (businessId: string, serviceId: string) =>
    ["review", "businesses", businessId, "services", serviceId, "questionnaire"] as const,

  // GAP-5: the niche/service catalog. Global (no business scoping), so it's
  // keyed only by the one filter the endpoint supports.
  reviewCatalog: (includeInactive: boolean) => ["review", "catalog", includeInactive] as const,

  // GAP-3: every filter that affects the result set is part of the key so a
  // filter/page/business change is always a distinct query, never a stale
  // cache hit from a different scope.
  reviewInboxReviews: (
    businessId: string,
    campaignId: string | undefined,
    locationId: string | undefined,
    rating: number | undefined,
    dateFrom: string | undefined,
    dateTo: string | undefined,
    page: number,
    pageSize: number,
  ) =>
    [
      "review",
      "businesses",
      businessId,
      "reviews",
      campaignId ?? "",
      locationId ?? "",
      rating ?? "",
      dateFrom ?? "",
      dateTo ?? "",
      page,
      pageSize,
    ] as const,

  reviewInboxFeedback: (
    businessId: string,
    campaignId: string | undefined,
    locationId: string | undefined,
    rating: number | undefined,
    dateFrom: string | undefined,
    dateTo: string | undefined,
    page: number,
    pageSize: number,
  ) =>
    [
      "review",
      "businesses",
      businessId,
      "feedback",
      campaignId ?? "",
      locationId ?? "",
      rating ?? "",
      dateFrom ?? "",
      dateTo ?? "",
      page,
      pageSize,
    ] as const,
};
