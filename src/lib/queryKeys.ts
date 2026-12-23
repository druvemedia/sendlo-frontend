import type { Period } from "@/types/analytics";
import type { AnalyticsRange } from "@/types/businessAnalytics";
import type { GmbPostListView } from "@/types/gmb";
import type { NotificationListQuery } from "@/types/notification";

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
  /** Task 16. The part, then the Google location ("all" = every location), then the rest: invalidating
   * `businessAnalyticsPart(part)` covers every location and range of that part. */
  businessAnalyticsPart: (part: string) => ["business-analytics", part] as const,
  businessAnalytics: (part: string, locationId?: string, range?: AnalyticsRange, extra = "") =>
    [
      "business-analytics",
      part,
      locationId ?? "all",
      range ? [range.period, range.dateFrom ?? "", range.dateTo ?? "", range.compare].join("|") : "",
      extra,
    ] as const,
  analyticsMetricDefinitions: ["analytics", "metric-definitions"] as const,
  usageSummary: ["usage", "summary"] as const,
  /** Every list query starts with `notificationLists`, so one invalidation refreshes the dropdown and the inbox. */
  notificationLists: ["notifications", "list"] as const,
  notificationList: (q: NotificationListQuery) =>
    ["notifications", "list", q.page, q.pageSize, q.category ?? "all", q.unreadOnly ? "unread" : "all"] as const,
  notificationUnreadCount: ["notifications", "unread-count"] as const,
  notificationPreferences: ["notifications", "preferences"] as const,
  /** Public, identical for everyone (no account data). */
  accountDeletionInfo: ["account-deletion", "info"] as const,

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

  // GMB (Google Business Profile) — hierarchical like the `review*` block above. Account, location,
  // context and automation keys exist so far; reviews/reply/posts keys arrive with their checkpoints. `gmbContext`
  // and `gmbAutomation` are deliberately kept as two independent keys under the same locationId (not
  // merged into one "settings" key) because their PUT semantics diverge — partial-merge vs
  // full-replace-with-defaults — and a mutation on one must never invalidate/clobber the other's cache.
  gmbAccounts: ["gmb", "accounts"] as const,
  gmbLocations: (accountId: string) => ["gmb", "accounts", accountId, "locations"] as const,
  gmbLocation: (locationId: string) => ["gmb", "locations", locationId] as const,
  gmbContext: (locationId: string) => ["gmb", "locations", locationId, "context"] as const,
  /** GMB-12G-4: keyed by the context's `updated_at`, so an upload/replace (which returns a fresh context) is
   * a new key — the preview can never show the previous logo after a successful replace. */
  gmbLogoPreview: (locationId: string, version: string) => ["gmb", "locations", locationId, "logo", version] as const,
  /** GMB-11G: the merged Google + owner services view for one location. */
  gmbServices: (locationId: string) => ["gmb", "locations", locationId, "services"] as const,
  gmbAutomation: (locationId: string) => ["gmb", "locations", locationId, "automation"] as const,
  // GMB-12H-2: recurring-series post auto-approval (separate from reply automation above).
  gmbPostAutomation: (locationId: string) => ["gmb", "locations", locationId, "post-automation"] as const,
  // Reviews. The list key is a prefix-extension of the location, so `gmbReviewsAll` invalidates every
  // cached page of one location's list. A review's detail and its reply draft live under two SEPARATE
  // roots ("reviews" / "review-replies"): the list never embeds reply state, and a reply mutation must
  // never be able to touch the detail or the list through a shared prefix.
  gmbReviewsAll: (locationId: string) => ["gmb", "locations", locationId, "reviews"] as const,
  gmbReviews: (locationId: string, page: number, pageSize: number) =>
    ["gmb", "locations", locationId, "reviews", page, pageSize] as const,
  gmbReview: (reviewId: string) => ["gmb", "reviews", reviewId] as const,
  gmbReply: (reviewId: string) => ["gmb", "review-replies", reviewId] as const,
  // Local Posts. A post's detail lives under its own root, apart from the per-location list; list rows
  // carry full workflow state inline, so mutations patch cached rows instead of refetching the list.
  gmbPostsAll: (locationId: string) => ["gmb", "locations", locationId, "posts"] as const,
  gmbPosts: (locationId: string, page: number, pageSize: number, view: GmbPostListView = "all") =>
    ["gmb", "locations", locationId, "posts", page, pageSize, view] as const,
  gmbPost: (postId: string) => ["gmb", "posts", postId] as const,
  // GMB-10G recurring post series. There is deliberately NO standalone schedule query key — a one-time
  // schedule (GMB-10F) is only ever read embedded in `gmbPost`/`gmbPosts` above, never fetched on its
  // own, so there is nothing separate to key.
  gmbPostSeriesAll: (locationId: string) => ["gmb", "locations", locationId, "post-series"] as const,
  gmbPostSeries: (seriesId: string) => ["gmb", "post-series", seriesId] as const,
  gmbSeriesOccurrences: (seriesId: string, page: number) => ["gmb", "post-series", seriesId, "occurrences", page] as const,
  // GMB-AUDIT-1 deep audits. An audit lives under its own root (it is fetched by id, never listed per location);
  // findings are a prefix-extension so one invalidation covers every filter combination.
  gmbAudit: (auditId: string) => ["gmb", "audits", auditId] as const,
  gmbAuditFindings: (auditId: string, domain: string, outcome: string) =>
    ["gmb", "audits", auditId, "findings", domain, outcome] as const,
  // GMB-AUDIT-4 history: its own root (not under "audits", so it never collides with an audit id);
  // `gmbAuditHistoryAll` invalidates every location/filter/page.
  gmbAuditHistoryAll: () => ["gmb", "audit-history"] as const,
  // GMB-AUDIT-5: `gmbActionsAll` invalidates every list/summary; one action has its own key.
  gmbActionsAll: () => ["gmb", "actions"] as const,
  gmbActions: (locationId: string, view: string, page: number, pageSize: number) =>
    ["gmb", "actions", "list", locationId, view, page, pageSize] as const,
  gmbActionSummary: (locationId: string) => ["gmb", "actions", "summary", locationId] as const,
  // GMB-AUTOFIX-P2: description fixes. `gmbFixesAll` invalidates every list/quota/fix.
  gmbFixesAll: () => ["gmb", "fixes"] as const,
  gmbLocationFixes: (locationId: string) => ["gmb", "fixes", "location", locationId] as const,
  gmbFixQuota: (locationId: string) => ["gmb", "fixes", "quota", locationId] as const,
  gmbFix: (fixId: string) => ["gmb", "fixes", "one", fixId] as const,
  // GMB-PHOTOS-1: everything is under the location, so `gmbPhotosAll` drops one location's list, batches and
  // previews together and can never touch another location's photos.
  gmbPhotosAll: (locationId: string) => ["gmb", "locations", locationId, "photos"] as const,
  gmbPhotos: (locationId: string, page: number, pageSize: number) =>
    ["gmb", "locations", locationId, "photos", "list", page, pageSize] as const,
  gmbPhotoBatch: (locationId: string, batchId: string) =>
    ["gmb", "locations", locationId, "photos", "batch", batchId] as const,
  /** The stored copy never changes after upload, so one fetch per photo id is enough. */
  gmbPhotoImage: (locationId: string, photoId: string) =>
    ["gmb", "locations", locationId, "photos", "image", photoId] as const,
  gmbAuditScheduleOptions: () => ["gmb", "audit-schedule-options"] as const,
  gmbAuditSchedule: (locationId: string) => ["gmb", "locations", locationId, "audit-schedule"] as const,
  gmbAuditHistory: (locationId: string, status: string, page: number, pageSize: number) =>
    ["gmb", "audit-history", locationId, status, page, pageSize] as const,
};
