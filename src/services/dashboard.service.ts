// Backend not implemented yet — no analytics/reporting/activity-log endpoint
// exists in any real service (frontend handbook §18-not-implemented.md §18.3,
// §18.9). The paths below (/dashboard/stats, /dashboard/timeseries,
// /dashboard/activity) are placeholder shapes only, never real backend
// contracts — do not treat them as documented endpoints. Kept mocked, behind
// USE_MOCK_API, purely so the still-designed (currently commented-out) stat
// cards/charts have something to render if re-enabled. Future integration:
// replace the USE_MOCK_API branch with a real call once such a service exists.
import { genericApiClient } from "@/lib/api/generic-client";
import { unwrap } from "@/lib/api/create-client";
import type { ApiEnvelope } from "@/lib/api/envelope";
import { mockDelay } from "@/lib/mock-delay";
import { mockDashboardStats, mockRecentActivity, generateTimeSeries } from "@/lib/mock-data";
import { USE_MOCK_API } from "@/config/constants";
import type { DashboardStat, RecentActivityItem, TimeSeriesPoint } from "@/types/dashboard";

export const dashboardService = {
  async getStats(): Promise<DashboardStat[]> {
    if (USE_MOCK_API) return mockDelay(mockDashboardStats);
    const { data } = await genericApiClient.get<ApiEnvelope<DashboardStat[]>>("/dashboard/stats");
    return unwrap(data);
  },

  async getTimeSeries(range: "daily" | "weekly" | "monthly"): Promise<TimeSeriesPoint[]> {
    if (USE_MOCK_API) {
      const points = generateTimeSeries(range === "daily" ? 14 : range === "weekly" ? 12 : 6);
      return mockDelay(points);
    }
    const { data } = await genericApiClient.get<ApiEnvelope<TimeSeriesPoint[]>>(`/dashboard/timeseries`, {
      params: { range },
    });
    return unwrap(data);
  },

  async getRecentActivity(): Promise<RecentActivityItem[]> {
    if (USE_MOCK_API) return mockDelay(mockRecentActivity);
    const { data } = await genericApiClient.get<ApiEnvelope<RecentActivityItem[]>>("/dashboard/activity");
    return unwrap(data);
  },
};
