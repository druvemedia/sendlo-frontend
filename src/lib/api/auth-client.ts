import { AUTH_API_URL } from "@/config/env";
import { createServiceClient } from "@/lib/api/create-client";

export const authApiClient = createServiceClient(AUTH_API_URL);
