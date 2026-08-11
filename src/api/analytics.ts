import { apiRequest } from "@/services/interceptor";
import { env } from "@/config/env";
import {
  OverviewResponse,
  MessagingResponse,
  EngagementResponse,
  AutomationAnalyticsResponse,
  FollowersResponse,
  ContentResponse,
  ConversionsResponse,
  MetricDefinitions,
  ClientEventBatchIn,
  ClientEventBatchResponse,
  AnalyticsPeriodParams,
  AnalyticsMessagingParams,
} from "@/types/analytics";

const BASE = env.analyticsApiUrl;

function toQuery(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) search.set(key, value);
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

function periodQuery({ period, date_from, date_to }: AnalyticsPeriodParams): string {
  return toQuery({ period, date_from, date_to });
}

export const analytics = {
  getOverview: (params: AnalyticsPeriodParams) =>
    apiRequest<OverviewResponse>(BASE, `/analytics/overview${periodQuery(params)}`),

  getMessaging: ({ channel_account_id, ...period }: AnalyticsMessagingParams) =>
    apiRequest<MessagingResponse>(
      BASE,
      `/analytics/messaging${toQuery({ period: period.period, date_from: period.date_from, date_to: period.date_to, channel_account_id })}`
    ),

  getEngagement: (params: AnalyticsPeriodParams) =>
    apiRequest<EngagementResponse>(BASE, `/analytics/engagement${periodQuery(params)}`),

  getAutomation: (params: AnalyticsPeriodParams) =>
    apiRequest<AutomationAnalyticsResponse>(BASE, `/analytics/automation${periodQuery(params)}`),

  getFollowers: (params: AnalyticsPeriodParams) =>
    apiRequest<FollowersResponse>(BASE, `/analytics/followers${periodQuery(params)}`),

  getContent: (params: AnalyticsPeriodParams) =>
    apiRequest<ContentResponse>(BASE, `/analytics/content${periodQuery(params)}`),

  getConversions: (params: AnalyticsPeriodParams) =>
    apiRequest<ConversionsResponse>(BASE, `/analytics/conversions${periodQuery(params)}`),

  getMetricDefinitions: () => apiRequest<MetricDefinitions>(BASE, "/analytics/metric-definitions"),

  trackEvents: (input: ClientEventBatchIn) =>
    apiRequest<ClientEventBatchResponse>(BASE, "/analytics/events", { method: "POST", body: input }),
};
