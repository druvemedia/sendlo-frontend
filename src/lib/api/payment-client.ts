import { PAYMENT_API_URL } from "@/config/env";
import { createServiceClient } from "@/lib/api/create-client";

export const paymentApiClient = createServiceClient(PAYMENT_API_URL);
