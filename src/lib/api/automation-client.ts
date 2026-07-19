import { AUTOMATION_API_URL } from "@/config/env";
import { createServiceClient } from "@/lib/api/create-client";

export const automationApiClient = createServiceClient(AUTOMATION_API_URL);
