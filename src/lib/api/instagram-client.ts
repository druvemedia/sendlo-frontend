import { INSTAGRAM_API_URL } from "@/config/env";
import { createServiceClient } from "@/lib/api/create-client";

export const instagramApiClient = createServiceClient(INSTAGRAM_API_URL);
