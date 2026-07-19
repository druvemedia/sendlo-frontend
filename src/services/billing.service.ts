import { apiClient } from "@/lib/api-client";
import { mockDelay } from "@/lib/mock-delay";
import { mockInvoices } from "@/lib/mock-data";
import { USE_MOCK_API } from "@/config/constants";
import type { Invoice } from "@/types/misc";

export const billingService = {
  async listInvoices(): Promise<Invoice[]> {
    if (USE_MOCK_API) return mockDelay(mockInvoices);
    const { data } = await apiClient.get<Invoice[]>("/billing/invoices");
    return data;
  },
};
