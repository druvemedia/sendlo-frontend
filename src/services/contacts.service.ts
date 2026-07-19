import { apiClient } from "@/lib/api-client";
import { mockDelay } from "@/lib/mock-delay";
import { mockContacts } from "@/lib/mock-data";
import { USE_MOCK_API } from "@/config/constants";
import type { Contact } from "@/types/misc";

export const contactsService = {
  async list(): Promise<Contact[]> {
    if (USE_MOCK_API) return mockDelay(mockContacts);
    const { data } = await apiClient.get<Contact[]>("/contacts");
    return data;
  },
};
