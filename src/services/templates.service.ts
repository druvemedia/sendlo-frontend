import { apiClient } from "@/lib/api-client";
import { mockDelay } from "@/lib/mock-delay";
import { mockTemplates } from "@/lib/mock-data";
import { USE_MOCK_API } from "@/config/constants";
import type { DmTemplate } from "@/types/misc";

export const templatesService = {
  async list(): Promise<DmTemplate[]> {
    if (USE_MOCK_API) return mockDelay(mockTemplates);
    const { data } = await apiClient.get<DmTemplate[]>("/templates");
    return data;
  },
  async duplicate(id: string): Promise<DmTemplate> {
    if (USE_MOCK_API) {
      const source = mockTemplates.find((t) => t.id === id)!;
      return mockDelay({ ...source, id: `tpl_${Date.now()}`, name: `${source.name} (copy)` }, 400);
    }
    const { data } = await apiClient.post<DmTemplate>(`/templates/${id}/duplicate`);
    return data;
  },
  async archive(id: string): Promise<void> {
    if (USE_MOCK_API) return mockDelay(undefined, 300);
    await apiClient.patch(`/templates/${id}`, { archived: true });
  },
};
