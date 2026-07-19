import { apiClient } from "@/lib/api-client";
import { mockDelay } from "@/lib/mock-delay";
import { mockIntegrations } from "@/lib/mock-data";
import { USE_MOCK_API } from "@/config/constants";
import type { Integration } from "@/types/misc";

export const integrationsService = {
  async list(): Promise<Integration[]> {
    if (USE_MOCK_API) return mockDelay(mockIntegrations);
    const { data } = await apiClient.get<Integration[]>("/integrations");
    return data;
  },
};
