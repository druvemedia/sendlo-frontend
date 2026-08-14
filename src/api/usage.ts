import { apiRequest } from "@/services/interceptor";
import { env } from "@/config/env";
import { UsageSummaryResponse } from "@/types/usage";

const BASE = env.usageApiUrl;

export const usage = {
  getSummary: () => apiRequest<UsageSummaryResponse>(BASE, "/usage"),
};
