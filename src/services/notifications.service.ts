import { apiClient } from "@/lib/api-client";
import { mockDelay } from "@/lib/mock-delay";
import { mockNotifications } from "@/lib/mock-data";
import { USE_MOCK_API } from "@/config/constants";
import type { AppNotification } from "@/types/misc";

export const notificationsService = {
  async list(): Promise<AppNotification[]> {
    if (USE_MOCK_API) return mockDelay(mockNotifications, 250);
    const { data } = await apiClient.get<AppNotification[]>("/notifications");
    return data;
  },
};
