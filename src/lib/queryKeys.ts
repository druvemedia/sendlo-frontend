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
};
