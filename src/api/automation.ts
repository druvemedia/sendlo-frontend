import { apiRequest } from "@/services/interceptor";
import { env } from "@/config/env";
import { Automation } from "@/types/automation";

const BASE = env.automationApiUrl;

export const automation = {
  list: () => apiRequest<Automation[]>(BASE, "/automation"),
};
