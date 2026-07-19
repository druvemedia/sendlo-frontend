import { apiClient } from "@/lib/api-client";
import { mockDelay } from "@/lib/mock-delay";
import { mockDashboardStats, mockRecentActivity, generateTimeSeries } from "@/lib/mock-data";
import { USE_MOCK_API } from "@/config/constants";
import type { DashboardStat, RecentActivityItem, TimeSeriesPoint } from "@/types/dashboard";

export const dashboardService = {
  async getStats(): Promise<DashboardStat[]> {
    if (USE_MOCK_API) return mockDelay(mockDashboardStats);
    const { data } = await apiClient.get<DashboardStat[]>("/dashboard/stats");
    return data;
  },

  async getTimeSeries(range: "daily" | "weekly" | "monthly"): Promise<TimeSeriesPoint[]> {
    if (USE_MOCK_API) {
      const points = generateTimeSeries(range === "daily" ? 14 : range === "weekly" ? 12 : 6);
      return mockDelay(points);
    }
    const { data } = await apiClient.get<TimeSeriesPoint[]>(`/dashboard/timeseries`, {
      params: { range },
    });
    return data;
  },

  async getRecentActivity(): Promise<RecentActivityItem[]> {
    if (USE_MOCK_API) return mockDelay(mockRecentActivity);
    const { data } = await apiClient.get<RecentActivityItem[]>("/dashboard/activity");
    return data;
  },
};
